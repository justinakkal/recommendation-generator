import { randomUUID } from "node:crypto";
import {
  ApprovalStatus,
  RecommendationStatus,
  RecommendationType,
  ValidationIssueCode,
  ValidationIssueSeverity,
  type ApplyApprovedInput,
  type ApplyApprovedResult,
  type Recommendation,
  type ValidationIssue,
  type WeeklyRunLedgerLine,
} from "@recommendation-generator/contracts";

export interface WeeklyRunLedger {
  runId: string;
  campaignId: number;
  lines: Map<string, number>;
}

/**
 * Deterministic post-approval ledger update (no DSP calls).
 */
export function applyRecommendationsToLedger(
  input: ApplyApprovedInput,
  initialLedger: WeeklyRunLedgerLine[],
): ApplyApprovedResult {
  const errors: ValidationIssue[] = [];
  const ledgerSnapshot = initialLedger.map((line) => ({
    ioLineCode: line.ioLineCode,
    workingBudget: line.workingBudget,
  }));
  const ledgerMap = new Map<string, number>();
  for (const line of initialLedger) {
    ledgerMap.set(line.ioLineCode, line.workingBudget);
  }

  const auditEvents: ApplyApprovedResult["auditEvents"] = [];
  const toApply = input.recommendations.filter(
    (r) =>
      (r.status === RecommendationStatus.approved ||
        r.status === RecommendationStatus.edited) &&
      (r.type === RecommendationType.reallocation ||
        r.type === RecommendationType.pacing_shift),
  );

  for (const rec of toApply) {
    if (
      rec.status !== RecommendationStatus.approved &&
      rec.status !== RecommendationStatus.edited
    ) {
      continue;
    }
    if (
      rec.type === RecommendationType.blocked ||
      rec.type === RecommendationType.informational
    ) {
      continue;
    }
    if (!rec.sourceLine || !rec.targetLine || !rec.amount) {
      errors.push({
        code: ValidationIssueCode.INVALID_REC,
        message: `Recommendation ${rec.id} missing line or amount.`,
        severity: ValidationIssueSeverity.error,
      });
      continue;
    }
    if (rec.approval.status === ApprovalStatus.blocked) {
      errors.push({
        code: ValidationIssueCode.APPROVAL_BLOCKED,
        message: `Recommendation ${rec.id} is approval-blocked.`,
        severity: ValidationIssueSeverity.error,
      });
      continue;
    }

    const before = Object.fromEntries(ledgerMap);
    const src = ledgerMap.get(rec.sourceLine) ?? 0;
    const tgt = ledgerMap.get(rec.targetLine) ?? 0;
    if (src < rec.amount) {
      errors.push({
        code: ValidationIssueCode.INSUFFICIENT_SOURCE,
        message: `Insufficient ${rec.sourceLine} working budget for $${rec.amount}.`,
        severity: ValidationIssueSeverity.error,
      });
      continue;
    }

    ledgerMap.set(rec.sourceLine, round2(src - rec.amount));
    ledgerMap.set(rec.targetLine, round2(tgt + rec.amount));
    const after = Object.fromEntries(ledgerMap);

    auditEvents.push({
      id: randomUUID(),
      recommendationId: rec.id,
      action: "apply_reallocation",
      timestamp: new Date().toISOString(),
      appliedBy: input.appliedBy,
      before,
      after,
      evidenceIds: rec.evidence.map((e) => e.source),
      idempotencyKey: `${input.runId}:${rec.id}`,
    });
  }

  const ledger: WeeklyRunLedgerLine[] = [...ledgerMap.entries()].map(
    ([ioLineCode, workingBudget]) => ({ ioLineCode, workingBudget }),
  );

  return {
    ok: errors.length === 0,
    ledger: errors.length === 0 ? ledger : ledgerSnapshot,
    auditEvents: errors.length === 0 ? auditEvents : [],
    errors,
  };
}

export function ledgerFromLineItems(
  items: Array<{ ioLineCode: string; netBudget: number }>,
): WeeklyRunLedgerLine[] {
  return items.map((li) => ({
    ioLineCode: li.ioLineCode,
    workingBudget: li.netBudget,
  }));
}

export function markRecommendationsExecuted(
  recommendations: Recommendation[],
  appliedIds: Set<string>,
  appliedBy: string,
  appliedAt: string,
): Recommendation[] {
  return recommendations.map((r) =>
    appliedIds.has(r.id)
      ? {
          ...r,
          status: RecommendationStatus.executed,
          appliedBy,
          appliedAt,
        }
      : r,
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}