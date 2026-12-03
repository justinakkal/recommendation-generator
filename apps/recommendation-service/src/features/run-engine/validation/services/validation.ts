import {
  EmailIntentType,
  ValidationIssueCode,
  ValidationIssueSeverity,
  type EmailIntentCandidate,
  type ValidationResult,
} from "@recommendation-generator/contracts";
import { CampaignRepository } from "../../../reconciliation/warehouse/services/campaign-repository.js";
import { WarehouseSqlite } from "../../../reconciliation/warehouse/services/sqlite.js";
import { validateEmailIntent as validateEmailIntentCore } from "../functions/email-intent-validator.js";
import { PolicyEngine } from "../../policy/services/policy-engine.js";
import { getEligibleApprovers } from "../../policy/functions/authority.js";
import { VALIDATE_API_SENDER } from "../../policy/constants.js";
import type { ReallocationProposal } from "../../policy/services/policy-engine.js";
import { getServiceRunStore } from "../../../../common/store/run-store.js";
import type { StoredWeeklyRun } from "../../../../common/store/run-store.js";
import type { CampaignContext } from "../../../reconciliation/warehouse/services/campaign-repository.js";

function emailThreadParticipants(
  intents: EmailIntentCandidate[],
): string[] {
  return intents.flatMap((i) => [
    i.senderEmail,
    ...i.toEmails,
    ...i.ccEmails,
  ]);
}

function findMatchingReallocationIntent(
  intents: EmailIntentCandidate[],
  sourceLine: string,
  targetLine: string,
  amount: number,
): EmailIntentCandidate | undefined {
  return intents.find((i) => {
    if (i.intentType !== EmailIntentType.reallocation) return false;
    const amt = i.amounts[0]?.amount;
    if (amt === undefined || amt !== amount) return false;
    if (i.sourceLine && i.sourceLine !== sourceLine) return false;
    if (i.targetLine && i.targetLine !== targetLine) return false;
    return true;
  });
}

function buildValidateReallocationProposal(
  ctx: CampaignContext,
  run: StoredWeeklyRun,
  input: Pick<
    ValidateReallocationInput,
    "sourceLine" | "targetLine" | "amount" | "availabilityEmails"
  >,
): ReallocationProposal {
  const intents = input.availabilityEmails ?? run.emailIntents ?? [];
  const match = findMatchingReallocationIntent(
    intents,
    input.sourceLine,
    input.targetLine,
    input.amount,
  );
  const thread = emailThreadParticipants(intents);
  const author = match
    ? ctx.contacts.find((c) => c.email === match.senderEmail.toLowerCase())
    : undefined;
  const eligible = getEligibleApprovers(ctx.contacts, ctx.terms);
  const authorEligible =
    author !== undefined &&
    eligible.some((e) => e.contactId === author.contactId);
  const writtenApprovalContactId =
    match && authorEligible ? author.contactId : undefined;

  return {
    sourceLine: input.sourceLine,
    targetLine: input.targetLine,
    amount: input.amount,
    intentType: EmailIntentType.reallocation,
    senderEmail: VALIDATE_API_SENDER,
    emailId: match?.emailId,
    threadEmails: thread.length ? thread : undefined,
    writtenApprovalContactId,
    availabilityEmails: intents,
  };
}

export interface ValidateEmailIntentInput {
  campaignCode: string;
  candidate: EmailIntentCandidate;
  emailHeaders?: Record<string, string>;
}

export interface ValidateReallocationInput {
  campaignCode: string;
  sourceLine: string;
  targetLine: string;
  amount: number;
  runId: string;
  runStoreDir: string;
  /** Optional thread context for availability routing. */
  availabilityEmails?: EmailIntentCandidate[];
}

export function validateEmailIntent(
  input: ValidateEmailIntentInput,
): ValidationResult {
  void input.emailHeaders;
  const warehouse = new WarehouseSqlite();
  try {
    const repo = new CampaignRepository(warehouse);
    const ctx = repo.loadContext(input.campaignCode);
    if (!ctx) {
      return {
        ok: false,
        errors: [
          {
            code: ValidationIssueCode.UNKNOWN_CAMPAIGN,
            message: `Campaign ${input.campaignCode} not found.`,
            severity: ValidationIssueSeverity.error,
          },
        ],
        warnings: [],
      };
    }
    const result = validateEmailIntentCore(ctx, input.candidate);
    return {
      ok: result.ok,
      errors: result.errors,
      warnings: result.warnings,
      resolvedIntent: result.resolvedIntent,
    };
  } finally {
    warehouse.close();
  }
}

export function validateReallocation(
  input: ValidateReallocationInput,
): ValidationResult {
  const warehouse = new WarehouseSqlite();
  try {
    const repo = new CampaignRepository(warehouse);
    const ctx = repo.loadContext(input.campaignCode);
    if (!ctx) {
      return {
        ok: false,
        errors: [
          {
            code: ValidationIssueCode.UNKNOWN_CAMPAIGN,
            message: `Campaign ${input.campaignCode} not found.`,
            severity: ValidationIssueSeverity.error,
          },
        ],
        warnings: [],
      };
    }

    const run = getServiceRunStore(input.runStoreDir).getRun(input.runId);
    if (!run || run.campaignCode !== input.campaignCode) {
      return {
        ok: false,
        errors: [
          {
            code: ValidationIssueCode.UNKNOWN_RUN,
            message: `Run ${input.runId} not found for campaign.`,
            severity: ValidationIssueSeverity.error,
          },
        ],
        warnings: [],
      };
    }

    const policy = new PolicyEngine(ctx);
    const proposal = buildValidateReallocationProposal(ctx, run, input);
    const result = policy.validateReallocation(
      proposal,
      run.pacing,
      run.asOfDate,
    );
    return {
      ok: result.ok,
      errors: result.errors,
      warnings: result.warnings,
      requiredApproval: result.requiredApproval,
      approval: result.approval,
    };
  } finally {
    warehouse.close();
  }
}