import { randomUUID } from "node:crypto";
import {
  ApprovalStatus,
  EmailIntentType,
  FlagSeverity,
  PacingStatus,
  RequiredApprovalLevel as RequiredApprovalLevelValue,
  RecommendationSourceFlagCode,
  RecommendationStatus,
  RecommendationType,
  ValidationIssueCode,
  type EmailIntentCandidate,
  type PacingRow,
  type Recommendation,
} from "@recommendation-generator/contracts";
import { formatUsdWhole } from "../../../reconciliation/ingest/functions/money.js";
import type { CampaignContext } from "../../../reconciliation/warehouse/services/campaign-repository.js";
import { PolicyEngine } from "../../policy/services/policy-engine.js";
import { SYSTEM_PACING_SENDER } from "../../policy/constants.js";
import { validateEmailIntent } from "../../validation/functions/email-intent-validator.js";
import { projectLine } from "../../../reconciliation/pacing/functions/projection.js";
import { emailThreadParticipants } from "../../policy/functions/thread-participants.js";

export interface BuildRecommendationsInput {
  ctx: CampaignContext;
  pacing: PacingRow[];
  asOfRunDate: string;
  emailIntents: EmailIntentCandidate[];
  includePacingShifts?: boolean;
}

/**
 * Builds email-derived and optional pacing-driven shift recommendations.
 */
export function buildRecommendations(
  input: BuildRecommendationsInput,
): Recommendation[] {
  const { ctx, pacing, asOfRunDate, emailIntents, includePacingShifts = true } =
    input;
  const policy = new PolicyEngine(ctx);
  const recs: Recommendation[] = [];

  for (const intent of emailIntents) {
    const validation = validateEmailIntent(ctx, intent);
    const thread = emailThreadParticipants(intent);
    const resolved = validation.resolvedIntent ?? intent;

    if (intent.intentType === EmailIntentType.amendment) {
      const anchorLine =
        resolved.sourceLine ??
        intent.sourceLine ??
        resolved.targetLine ??
        intent.targetLine;
      if (!anchorLine) continue;

      const approval =
        policy.validateReallocation(
          {
            sourceLine: anchorLine,
            targetLine: resolved.targetLine ?? intent.targetLine ?? anchorLine,
            amount: 0,
            intentType: EmailIntentType.amendment,
            senderEmail: intent.senderEmail,
            emailId: intent.emailId,
            threadEmails: thread,
            availabilityEmails: emailIntents,
          },
          pacing,
          asOfRunDate,
        ).approval ?? undefined;

      recs.push({
        id: randomUUID(),
        type: RecommendationType.informational,
        sourceLine: anchorLine,
        targetLine: resolved.targetLine ?? intent.targetLine,
        status: RecommendationStatus.blocked,
        flags: [
          {
            code: RecommendationSourceFlagCode.AMENDMENT,
            severity: FlagSeverity.error,
            message:
              "Flight extension / budget-shape change requires signed amended IO.",
          },
          ...validation.errors.map((e) => ({
            code: e.code,
            severity: FlagSeverity.error,
            message: e.message,
          })),
          ...validation.warnings
            .filter((w) => w.code !== ValidationIssueCode.INTENT_AMENDMENT)
            .map((w) => ({
              code: w.code,
              severity: FlagSeverity.warning,
              message: w.message,
            })),
        ],
        evidence: [
          { source: intent.emailId, detail: intent.summary },
        ],
        approval: approval ?? {
          required: RequiredApprovalLevelValue.amendment,
          status: ApprovalStatus.blocked,
          suggestedApprovers: [],
        },
        narrativeDraft: intent.summary,
        emailId: intent.emailId,
      });
      continue;
    }

    if (intent.intentType !== EmailIntentType.reallocation) continue;

    const sourceLine = resolved.sourceLine;
    const targetLine = resolved.targetLine;
    const amount = resolved.amounts?.[0]?.amount ?? intent.amounts[0]?.amount ?? 0;

    if (!sourceLine || !targetLine || amount <= 0) {
      recs.push({
        id: randomUUID(),
        type: RecommendationType.blocked,
        sourceLine,
        targetLine,
        amount: amount > 0 ? amount : undefined,
        status: RecommendationStatus.blocked,
        flags: [
          ...validation.errors.map((e) => ({
            code: e.code,
            severity: FlagSeverity.error,
            message: e.message,
          })),
          ...validation.warnings.map((w) => ({
            code: w.code,
            severity: FlagSeverity.warning,
            message: w.message,
          })),
        ],
        evidence: [
          { source: intent.emailId, detail: intent.summary, amount },
        ],
        approval: {
          required: RequiredApprovalLevelValue.none,
          status: ApprovalStatus.blocked,
          suggestedApprovers: [],
        },
        narrativeDraft: intent.summary,
        emailId: intent.emailId,
      });
      continue;
    }

    const sender = ctx.contacts.find(
      (c) => c.email === intent.senderEmail.toLowerCase(),
    );

    const policyResult = policy.validateReallocation(
      {
        sourceLine,
        targetLine,
        amount,
        intentType: EmailIntentType.reallocation,
        senderEmail: intent.senderEmail,
        emailId: intent.emailId,
        threadEmails: thread,
        writtenApprovalContactId: sender?.contactId,
        availabilityEmails: emailIntents,
      },
      pacing,
      asOfRunDate,
    );

    const blocked =
      !policyResult.ok ||
      !validation.ok ||
      policyResult.approval?.status === ApprovalStatus.blocked;
    const ageDays = daysBetween(intent.sentDate, asOfRunDate);

    recs.push({
      id: randomUUID(),
      type: blocked ? RecommendationType.blocked : RecommendationType.reallocation,
      sourceLine,
      targetLine,
      amount,
      status: blocked ? RecommendationStatus.blocked : RecommendationStatus.pending,
      flags: [
        ...(!blocked && ageDays > STALE_REQUEST_DAYS
          ? [
              {
                code: RecommendationSourceFlagCode.STALE_REQUEST,
                severity: FlagSeverity.warning,
                message: `Requested ${ageDays} days before this run (${intent.sentDate}). Check the platform and the thread to confirm it hasn't already been actioned.`,
              },
            ]
          : []),
        ...validation.errors
          .filter((e) => e.code !== ValidationIssueCode.SENDER_NOT_AUTHORIZED)
          .map((e) => ({
            code: e.code,
            severity: FlagSeverity.error,
            message: e.message,
          })),
        ...validation.warnings.map((w) => ({
          code: w.code,
          severity: FlagSeverity.warning,
          message: w.message,
        })),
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
      ],
      evidence: [
        {
          source: intent.emailId,
          detail: intent.summary,
          amount,
        },
      ],
      approval:
        policyResult.approval ?? {
          required: policyResult.requiredApproval,
          status: ApprovalStatus.needs_approval,
          suggestedApprovers: [],
        },
      narrativeDraft: intent.summary,
      emailId: intent.emailId,
    });
  }

  if (includePacingShifts) {
    const clientLines = new Set<string>();
    for (const r of recs) {
      if (
        r.type === RecommendationType.reallocation ||
        r.type === RecommendationType.informational
      ) {
        if (r.sourceLine) clientLines.add(r.sourceLine);
        if (r.targetLine) clientLines.add(r.targetLine);
      }
    }
    recs.push(
      ...buildPacingShifts(ctx, pacing, asOfRunDate, policy, clientLines),
    );
  }

  linkAmendmentsToMoves(recs);
  return recs;
}

/**
 * Flags moves that touch a line an amendment would change, on both cards, so
 * the AM decides them together. Links only; neither card's policy changes.
 */
function linkAmendmentsToMoves(recs: Recommendation[]): void {
  for (const amendment of recs) {
    if (amendment.type !== RecommendationType.informational || !amendment.sourceLine) continue;
    const line = amendment.sourceLine;
    for (const move of recs) {
      if (move === amendment || move.type === RecommendationType.informational) continue;
      if (move.sourceLine !== line && move.targetLine !== line) continue;
      move.flags.push({
        code: RecommendationSourceFlagCode.RELATED_REQUEST,
        severity: FlagSeverity.info,
        message: `Related: email ${amendment.emailId} asks for a flight/budget change on ${line}. If it's signed, ${line}'s pacing changes, so decide both together.`,
      });
      amendment.flags.push({
        code: RecommendationSourceFlagCode.RELATED_REQUEST,
        severity: FlagSeverity.info,
        message: `Related: ${move.emailId ? `email ${move.emailId}` : "a pacing shift"} moves ${formatUsdWhole(move.amount ?? 0)} ${move.sourceLine} → ${move.targetLine}, which touches ${line}. Decide both together.`,
      });
    }
  }
}

/**
 * At most one shift per run: from the line projected to leave the most budget
 * unspent to the line projected to run out earliest, capped at the no-approval
 * limit. Lines a client asked about this week are left alone.
 */
function buildPacingShifts(
  ctx: CampaignContext,
  pacing: PacingRow[],
  asOfRunDate: string,
  policy: PolicyEngine,
  clientLines: Set<string>,
): Recommendation[] {
  const maxPct = ctx.terms.maxUnapprovedReallocation;
  const lines = new Map(ctx.lineItems.map((l) => [l.ioLineCode, l]));
  const candidates = pacing.flatMap((row) => {
    const li = lines.get(row.ioLineCode);
    if (!li || clientLines.has(row.ioLineCode)) return [];
    return [{ row, li, p: projectLine(li, row) }];
  });

  const sources = candidates
    .filter(
      (c) =>
        c.row.status === PacingStatus.behind && c.p.projectedUnspent > 0,
    )
    .sort((a, b) => b.p.projectedUnspent - a.p.projectedUnspent);
  const targets = candidates
    .filter((c) => c.row.status === PacingStatus.ahead && c.p.exhaustsOn)
    .sort(
      (a, b) =>
        a.p.exhaustsOn!.localeCompare(b.p.exhaustsOn!) ||
        b.row.variancePct - a.row.variancePct,
    );

  for (const source of sources) {
    for (const target of targets) {
      const shortfall = target.p.projectedSpend - target.li.netBudget;
      const amount = round2(
        Math.min(
          source.p.projectedUnspent,
          shortfall,
          source.li.netBudget * maxPct,
        ),
      );
      if (amount < 500) continue;

      const policyResult = policy.validateReallocation(
        {
          sourceLine: source.li.ioLineCode,
          targetLine: target.li.ioLineCode,
          amount,
          intentType: EmailIntentType.reallocation,
          senderEmail: SYSTEM_PACING_SENDER,
        },
        pacing,
        asOfRunDate,
      );
      if (
        !policyResult.ok ||
        policyResult.requiredApproval !== RequiredApprovalLevelValue.none
      ) {
        continue;
      }

      const skipped = [...clientLines].sort().join(", ");
      return [
        {
          id: randomUUID(),
          type: RecommendationType.pacing_shift,
          sourceLine: source.li.ioLineCode,
          targetLine: target.li.ioLineCode,
          amount,
          status: RecommendationStatus.pending,
          flags: [
            {
              code: RecommendationSourceFlagCode.PACING_DRIVEN,
              severity: FlagSeverity.info,
              message: `${source.li.ioLineCode} is on track to leave ${formatUsdWhole(source.p.projectedUnspent)} unspent; ${target.li.ioLineCode} runs out around ${target.p.exhaustsOn}. ${formatUsdWhole(amount)} is within the ${(maxPct * 100).toFixed(0)}% no-approval limit on ${source.li.ioLineCode}.${skipped ? ` Left ${skipped} alone because a client asked about them this week.` : ""}`,
            },
          ],
          evidence: [
            {
              source: "pacing",
              detail: `${source.li.ioLineCode} ${formatUsdWhole(source.p.dailyRunRate)}/day, projected ${formatUsdWhole(source.p.projectedSpend)} of ${formatUsdWhole(source.li.netBudget)}; ${target.li.ioLineCode} ${formatUsdWhole(target.p.dailyRunRate)}/day, projected ${formatUsdWhole(target.p.projectedSpend)} of ${formatUsdWhole(target.li.netBudget)}`,
              amount,
            },
          ],
          approval: policyResult.approval ?? {
            required: RequiredApprovalLevelValue.none,
            status: ApprovalStatus.not_needed,
            suggestedApprovers: [],
          },
          narrativeDraft: `Pacing suggestion: move ${formatUsdWhole(amount)} from ${source.li.ioLineCode} (projected underspend) to ${target.li.ioLineCode} (runs out early). Traders should still try to lift ${source.li.ioLineCode} delivery.`,
        },
      ];
    }
  }

  return [];
}

const STALE_REQUEST_DAYS = 7;

function daysBetween(fromIso: string, toIso: string): number {
  const ms =
    new Date(`${toIso}T12:00:00Z`).getTime() -
    new Date(`${fromIso}T12:00:00Z`).getTime();
  return Math.round(ms / 86_400_000);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}