import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  EmailIntentTypeSchema,
  FlagSeverity,
  RunFlagCode,
  WeeklyRunStatus,
  type EmailIntentCandidate,
} from "@recommendation-generator/contracts";
import { logInfo, logWarn } from "@recommendation-generator/logging";
import {
  CampaignRepository,
  EmailIngestor,
  WarehouseSqlite,
  buildRecommendations,
  ledgerFromLineItems,
  loadManifest,
  manifestToIngestionJob,
  executeManifestReconcile,
} from "../../index.js";
import type { ServiceEnv } from "../../../env.js";
import { extractEmailIntent } from "../../validate/services/agent-gateway-client.js";
import { getServiceRunStore, type StoredWeeklyRun } from "../../../common/store/run-store.js";
import { flagIoDbAuthorityMismatch } from "../../run-engine/policy/functions/authority.js";

export class MissingManifestError extends Error {
  constructor(campaignCode: string, asOfDate: string) {
    super(`No manifest for ${campaignCode} week ending ${asOfDate}`);
    this.name = "MissingManifestError";
  }
}

export class MissingInputsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MissingInputsError";
  }
}

function findManifestFile(
  env: ServiceEnv,
  campaignCode: string,
  asOfDate: string,
): string | undefined {
  if (!fs.existsSync(env.manifestsDir)) return undefined;
  for (const file of fs
    .readdirSync(env.manifestsDir)
    .filter((f) => f.endsWith(".json"))) {
    const raw = JSON.parse(
      fs.readFileSync(path.join(env.manifestsDir, file), "utf8"),
    ) as { campaignCode: string; asOfDate: string };
    if (raw.campaignCode === campaignCode && raw.asOfDate === asOfDate) {
      return path.join(env.manifestsDir, file);
    }
  }
  return undefined;
}

interface IngestedEmail {
  id: string;
  fromName: string;
  fromEmail: string;
  to: string[];
  cc: string[];
  sentDate: string;
  subject: string;
  body: string;
}

function toIntentCandidate(
  email: IngestedEmail,
  candidate: import("../../validate/services/agent-gateway-client.js").ExtractEmailIntentResult["candidate"],
  availability: Array<{ contact: string; statement: string; evidenceSpan: unknown }>,
): EmailIntentCandidate {
  return {
    emailId: email.id,
    intentType: EmailIntentTypeSchema.parse(candidate.intentType),
    amounts: candidate.amounts.map((a) => ({
      amount: a.value,
      currency: a.currency,
      rawText: a.rawText,
    })),
    channels: candidate.channels,
    evidenceSpans: candidate.evidenceSpans.map((s) => s.text),
    confidence: candidate.confidence,
    summary: candidate.summary,
    availabilityStatements: availability.map((a) => ({
      contact: a.contact,
      statement: a.statement,
      evidenceSpan:
        typeof a.evidenceSpan === "object" && a.evidenceSpan !== null
          ? JSON.stringify(a.evidenceSpan)
          : String(a.evidenceSpan),
    })),
    senderEmail: email.fromEmail,
    senderName: email.fromName,
    sentDate: email.sentDate,
    toEmails: email.to,
    ccEmails: email.cc,
    subject: email.subject,
  };
}

export async function createWeeklyRun(
  env: ServiceEnv,
  campaignCode: string,
  asOfDate: string,
): Promise<StoredWeeklyRun> {
  const manifestFile = findManifestFile(env, campaignCode, asOfDate);
  if (!manifestFile) {
    throw new MissingManifestError(campaignCode, asOfDate);
  }

  const manifest = loadManifest(manifestFile);
  const job = manifestToIngestionJob(manifest, path.basename(manifestFile));
  if (job.status !== "ready") {
    throw new MissingInputsError(
      `Missing weekly files: ${(job.missing ?? []).join(", ")}`,
    );
  }

  logInfo("orchestrator", "run started", { campaignCode, asOfDate });

  const reconcile = executeManifestReconcile(manifest);
  const warehouse = new WarehouseSqlite(manifest.warehouseDb);
  const repo = new CampaignRepository(warehouse);
  const ctx = repo.loadContext(campaignCode);
  warehouse.close();

  if (!ctx) {
    throw new Error(`Campaign not found: ${campaignCode}`);
  }

  const emailIntents: EmailIntentCandidate[] = [];
  const runFlags: import("../../../common/store/run-store.js").RunFlag[] = [];
  if (manifest.inputs.emailGlob) {
    const ingestor = new EmailIngestor();
    const emails = ingestor.ingestFromGlob(manifest.inputs.emailGlob);
    for (const email of emails) {
      try {
        const extracted = await extractEmailIntent(env.agentGatewayUrl, email);
        emailIntents.push(
          toIntentCandidate(email, extracted.candidate, extracted.availability),
        );
        logInfo("orchestrator", "email extracted", {
          emailId: email.id,
          intentType: extracted.candidate.intentType,
        });
      } catch (err) {
        logWarn(
          "orchestrator",
          "email extract failed",
          err,
          { emailId: email.id },
        );
        runFlags.push({
          code: RunFlagCode.EMAIL_EXTRACT_FAILED,
          severity: FlagSeverity.warning,
          message: `Could not extract intent for “${email.subject}” (${email.id}); run continued without it.`,
        });
      }
    }
    const failedCount = runFlags.length;
    if (failedCount) {
      runFlags.unshift({
        code: RunFlagCode.PARTIAL_EMAIL_EXTRACT,
        severity: FlagSeverity.info,
        message: `${failedCount} email(s) skipped — check agent-gateway / AGENT_EXTRACT_MODE.`,
      });
    }
  }

  for (const m of flagIoDbAuthorityMismatch(ctx.contacts, ctx.terms)) {
    runFlags.push({
      code: RunFlagCode.IO_DB_AUTHORITY_MISMATCH,
      severity: FlagSeverity.warning,
      message: `${m.fullName} has "${m.dbAuthority}" authority in the warehouse but isn't named in the signed IO. The IO wins; fix the warehouse.`,
    });
  }

  const recommendations = buildRecommendations({
    ctx,
    pacing: reconcile.pacing,
    asOfRunDate: asOfDate,
    emailIntents,
    includePacingShifts: true,
  });

  const run: StoredWeeklyRun = {
    runId: randomUUID(),
    campaignId: ctx.summary.campaignId,
    campaignCode,
    asOfDate,
    status: WeeklyRunStatus.in_review,
    pacing: reconcile.pacing,
    recommendations,
    ledger: ledgerFromLineItems(
      ctx.lineItems.map((li) => ({
        ioLineCode: li.ioLineCode,
        netBudget: li.netBudget,
      })),
    ),
    emailIntents,
    ...(runFlags.length ? { runFlags } : {}),
  };

  getServiceRunStore(env.runStoreDir).saveRun(run);
  logInfo("orchestrator", "run saved", {
    runId: run.runId,
    campaignCode,
    recommendations: recommendations.length,
    emailIntents: emailIntents.length,
    runFlags: run.runFlags?.length ?? 0,
  });
  return run;
}