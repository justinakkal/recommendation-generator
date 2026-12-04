import {
  ApprovalStatus,
  RecommendationStatus,
  RecommendationType,
  WeeklyRunStatus,
  ValidationIssueCode,
  ValidationIssueSeverity,
  type ValidationIssue,
} from "@recommendation-generator/contracts";
import type { ServiceEnv } from "../../../env.js";
import { getServiceRunStore } from "../../../common/store/run-store.js";
import { amCanAccessRun } from "../../campaigns/functions/am-access.js";
import {
  applyRecommendationsToLedger,
  markRecommendationsExecuted,
} from "../../run-engine/apply/services/apply-approved.js";
import { validateRecommendationForRun } from "../../validate/services/recommendation-policy.js";
import { logInfo, logWarn } from "@recommendation-generator/logging";

export type ApplyApprovedRunResult =
  | {
      ok: true;
      ledger: Array<{ ioLineCode: string; workingBudget: number }>;
      auditEvents: unknown[];
    }
  | {
      ok: false;
      status: 400 | 403 | 404;
      message: string;
      errors?: ValidationIssue[];
    };

export function applyApprovedRun(
  env: ServiceEnv,
  amEmail: string,
  runId: string,
): ApplyApprovedRunResult {
  const store = getServiceRunStore(env.runStoreDir);
  const run = store.getRun(runId);
  if (!run) {
    return { ok: false, status: 404, message: "Run not found" };
  }
  if (!amCanAccessRun(env, amEmail, run)) {
    return { ok: false, status: 403, message: "Forbidden" };
  }
  if (run.status === WeeklyRunStatus.applied) {
    return { ok: false, status: 400, message: "Run was already applied" };
  }

  const policyErrors = run.recommendations
    .filter(
      (r) =>
        (r.status === RecommendationStatus.approved ||
          r.status === RecommendationStatus.edited) &&
        (r.type === RecommendationType.reallocation ||
          r.type === RecommendationType.pacing_shift),
    )
    .flatMap((rec) => {
      const policy = validateRecommendationForRun(env, run, rec);
      const approvalStatus = policy.approval?.status ?? "not_needed";
      const approvalOnFile =
        approvalStatus === ApprovalStatus.not_needed ||
        approvalStatus === ApprovalStatus.satisfied;
      if (policy.ok && approvalOnFile) {
        return [];
      }
      if (policy.errors.length) return policy.errors;
      return [
        {
          code: approvalOnFile
            ? ValidationIssueCode.POLICY_BLOCKED
            : ValidationIssueCode.APPROVAL_NOT_ON_FILE,
          message: approvalOnFile
            ? `Recommendation ${rec.id} is blocked by policy.`
            : `${rec.sourceLine} → ${rec.targetLine} $${rec.amount?.toLocaleString()} needs written approval from an IO-named contact before it can be applied.`,
          severity: ValidationIssueSeverity.error,
        },
      ];
    });

  if (policyErrors.length > 0) {
    logWarn("apply", "apply blocked by policy", undefined, {
      runId,
      errors: policyErrors.length,
    });
    return {
      ok: false,
      status: 400,
      message: policyErrors.map((e) => e.message).join("; "),
      errors: policyErrors,
    };
  }

  const result = applyRecommendationsToLedger(
    {
      runId,
      campaignId: run.campaignId,
      recommendations: run.recommendations,
      appliedBy: amEmail,
    },
    run.ledger,
  );

  if (!result.ok) {
    return {
      ok: false,
      status: 400,
      message: result.errors.map((e) => e.message).join("; "),
      errors: result.errors,
    };
  }

  const appliedIds = new Set(
    run.recommendations
      .filter(
        (r) =>
          (r.status === RecommendationStatus.approved ||
            r.status === RecommendationStatus.edited) &&
          (r.type === RecommendationType.reallocation ||
            r.type === RecommendationType.pacing_shift),
      )
      .map((r) => r.id),
  );
  const appliedAt = new Date().toISOString().slice(0, 10);
  const nextRecs = markRecommendationsExecuted(
    run.recommendations,
    appliedIds,
    amEmail,
    appliedAt,
  );

  store.saveRun({
    ...run,
    status: WeeklyRunStatus.applied,
    recommendations: nextRecs,
    ledger: result.ledger,
  });

  logInfo("apply", "run applied", {
    runId,
    campaignCode: run.campaignCode,
    moves: appliedIds.size,
    auditEvents: result.auditEvents.length,
  });

  return {
    ok: true,
    ledger: result.ledger,
    auditEvents: result.auditEvents,
  };
}