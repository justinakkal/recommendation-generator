import path from "node:path";
import {
  ApprovalStatus,
  EmailIntentType,
  FlagSeverity,
  RequiredApprovalLevel as RequiredApprovalLevelValue,
  RETAINED_RECOMMENDATION_FLAG_CODES,
  RecommendationType,
  ValidationIssueCode,
  ValidationIssueSeverity,
  type Recommendation,
  type RecommendationSourceFlagCode,
  type ValidateReallocationResult,
} from "@recommendation-generator/contracts";
import { CampaignRepository, PolicyEngine, WarehouseSqlite } from "../../index.js";
import { SYSTEM_PACING_SENDER } from "../../run-engine/policy/constants.js";
import { emailThreadParticipants } from "../../run-engine/policy/functions/thread-participants.js";
import { resolveLineFromChannels } from "../../run-engine/validation/functions/resolve-line-from-channel.js";
import type { StoredWeeklyRun } from "../../../common/store/run-store.js";
import type { ServiceEnv } from "../../../env.js";

/**
 * Re-run IO policy for a stored recommendation using the run's pacing snapshot
 * (not a fresh reconcile), so edits and apply cannot drift from run state.
 */
export function validateRecommendationForRun(
  env: ServiceEnv,
  run: StoredWeeklyRun,
  rec: Recommendation,
): ValidateReallocationResult {
  if (
    rec.type === RecommendationType.blocked ||
    rec.type === RecommendationType.informational
  ) {
    return {
      ok: false,
      errors: [
        {
          code: ValidationIssueCode.NOT_APPLICABLE,
          message: "Blocked or informational recommendations cannot be applied.",
          severity: ValidationIssueSeverity.error,
        },
      ],
      warnings: [],
      requiredApproval: RequiredApprovalLevelValue.none,
    };
  }

  if (!rec.sourceLine || !rec.targetLine || rec.amount === undefined) {
    return {
      ok: false,
      errors: [
        {
          code: ValidationIssueCode.INVALID_REC,
          message: "Recommendation is missing source, target, or amount.",
          severity: ValidationIssueSeverity.error,
        },
      ],
      warnings: [],
      requiredApproval: RequiredApprovalLevelValue.none,
    };
  }

  const warehouse = new WarehouseSqlite(
    path.join(env.seedDir, "campaign_reference.db"),
  );
  const repo = new CampaignRepository(warehouse);
  const ctx = repo.loadContext(run.campaignCode);
  warehouse.close();

  if (!ctx) {
    return {
      ok: false,
      errors: [
        {
          code: ValidationIssueCode.UNKNOWN_CAMPAIGN,
          message: `Campaign ${run.campaignCode} not found.`,
          severity: ValidationIssueSeverity.error,
        },
      ],
      warnings: [],
      requiredApproval: RequiredApprovalLevelValue.none,
    };
  }

  const intents = run.emailIntents ?? [];
  const intent = rec.emailId
    ? intents.find((e) => e.emailId === rec.emailId)
    : undefined;
  const senderEmail =
    rec.type === RecommendationType.pacing_shift
      ? SYSTEM_PACING_SENDER
      : (intent?.senderEmail ?? "");
  if (
    rec.type === RecommendationType.reallocation &&
    !senderEmail
  ) {
    return {
      ok: false,
      errors: [
        {
          code: ValidationIssueCode.UNKNOWN_SENDER,
          message: "Cannot re-validate email recommendation without sender context.",
          severity: ValidationIssueSeverity.error,
        },
      ],
      warnings: [],
      requiredApproval: RequiredApprovalLevelValue.none,
    };
  }

  const thread = intent ? emailThreadParticipants(intent) : undefined;
  const sender = senderEmail
    ? ctx.contacts.find((c) => c.email === senderEmail.toLowerCase())
    : undefined;
  const requested = intent?.amounts?.[0]?.amount;
  const intentSource = intent
    ? resolveLineFromChannels(intent.sourceLine ?? undefined, intent.channels ?? [], ctx, "source")
    : undefined;
  const intentTarget = intent
    ? resolveLineFromChannels(intent.targetLine ?? undefined, intent.channels ?? [], ctx, "target")
    : undefined;
  const withinWrittenRequest =
    intent !== undefined &&
    rec.sourceLine === intentSource &&
    rec.targetLine === intentTarget &&
    requested !== undefined &&
    rec.amount <= requested;

  const policy = new PolicyEngine(ctx);
  return policy.validateReallocation(
    {
      sourceLine: rec.sourceLine,
      targetLine: rec.targetLine,
      amount: rec.amount,
      intentType: EmailIntentType.reallocation,
      senderEmail:
        senderEmail ||
        (rec.type === RecommendationType.pacing_shift
          ? SYSTEM_PACING_SENDER
          : ""),
      emailId: rec.emailId,
      threadEmails: thread,
      writtenApprovalContactId: withinWrittenRequest ? sender?.contactId : undefined,
      availabilityEmails: intents,
    },
    run.pacing,
    run.asOfDate,
  );
}

export function mergePolicyIntoRecommendation(
  rec: Recommendation,
  policyResult: ValidateReallocationResult,
  status: Recommendation["status"],
): Recommendation {
  const policyFlags = [
    ...policyResult.errors.map((e) => ({
      code: e.code,
      severity: FlagSeverity.error,
      message: e.message,
    })),
    ...policyResult.warnings.map((w) => ({
      code: w.code,
      severity: FlagSeverity.warning,
      message: w.message,
    })),
  ];
  const retained = rec.flags.filter((f) =>
    RETAINED_RECOMMENDATION_FLAG_CODES.has(
      f.code as RecommendationSourceFlagCode,
    ),
  );

  return {
    ...rec,
    status,
    flags: [...retained, ...policyFlags],
    approval: policyResult.approval ?? {
      required: policyResult.requiredApproval,
      status: policyResult.ok
        ? ApprovalStatus.needs_approval
        : ApprovalStatus.blocked,
      suggestedApprovers: [],
    },
  };
}