import {
  EmailIntentType,
  PacingStatus,
  RequiredApprovalLevel as RequiredApprovalLevelValue,
  ValidationIssueCode,
  ValidationIssueSeverity,
  type EmailIntentCandidate,
  type IoLineItem,
  type IoTerms,
  type PacingRow,
  type RequiredApprovalLevel,
  type ValidateReallocationResult,
  type ValidationIssue,
} from "@recommendation-generator/contracts";
import { formatUsdWhole } from "../../../reconciliation/ingest/functions/money.js";
import { SYSTEM_PACING_SENDER, VALIDATE_API_SENDER } from "../constants.js";
import type { CampaignContext } from "../../../reconciliation/warehouse/services/campaign-repository.js";
import { buildApprovalBlock } from "./approval-routing.js";
import { getEligibleApprovers } from "../functions/authority.js";
import { isRetargetingLine } from "../functions/retargeting.js";
import { projectLine, requiredDailyRate } from "../../../reconciliation/pacing/functions/projection.js";

export interface ReallocationProposal {
  sourceLine: string;
  targetLine: string;
  amount: number;
  intentType: EmailIntentCandidate["intentType"];
  senderEmail: string;
  emailId?: string;
  threadEmails?: string[];
  writtenApprovalContactId?: number;
  availabilityEmails?: EmailIntentCandidate[];
}

/**
 * Deterministic IO policy: 15% rule, retargeting cap, amendment vs realloc.
 */
export class PolicyEngine {
  constructor(private readonly ctx: CampaignContext) {}

  validateReallocation(
    proposal: ReallocationProposal,
    pacing: PacingRow[],
    asOfRunDate: string,
  ): ValidateReallocationResult {
    const errors: ValidationIssue[] = [];
    const warnings: ValidationIssue[] = [];

    const sender = this.ctx.contacts.find(
      (c) => c.email === proposal.senderEmail.toLowerCase(),
    );

    if (proposal.intentType === EmailIntentType.amendment) {
      const approval = buildApprovalBlock({
        required: RequiredApprovalLevelValue.amendment,
        terms: this.ctx.terms,
        contacts: this.ctx.contacts,
        accountTeam: this.ctx.accountTeam,
        asOfRunDate,
        threadEmails: proposal.threadEmails,
        availabilityEmails: proposal.availabilityEmails,
      });
      errors.push({
        code: ValidationIssueCode.AMENDMENT_REQUIRED,
        message:
          "Flight or total-budget change requires signed amended IO — cannot apply as reallocation.",
        severity: ValidationIssueSeverity.error,
      });
      return {
        ok: false,
        errors,
        warnings,
        requiredApproval: RequiredApprovalLevelValue.amendment,
        approval,
      };
    }

    const eligible = getEligibleApprovers(
      this.ctx.contacts,
      this.ctx.terms,
    );
    const senderEligible = sender
      ? eligible.some((e) => e.contactId === sender.contactId)
      : false;

    const syntheticSender =
      proposal.senderEmail === SYSTEM_PACING_SENDER ||
      proposal.senderEmail === VALIDATE_API_SENDER;

    if (!senderEligible && !syntheticSender) {
      errors.push({
        code: ValidationIssueCode.UNAUTHORIZED_REQUESTER,
        message: `Requester lacks IO-named approval authority (${proposal.senderEmail}).`,
        severity: ValidationIssueSeverity.error,
      });
    }

    const source = findLine(this.ctx.lineItems, proposal.sourceLine);
    const target = findLine(this.ctx.lineItems, proposal.targetLine);
    if (!source || !target) {
      errors.push({
        code: ValidationIssueCode.UNKNOWN_LINE,
        message: "Source or target line not found on this campaign.",
        severity: ValidationIssueSeverity.error,
      });
    }

    if (source && proposal.amount > source.netBudget) {
      errors.push({
        code: ValidationIssueCode.EXCEEDS_LINE_BUDGET,
        message: `Amount $${proposal.amount.toLocaleString()} exceeds ${source.ioLineCode} IO net budget ($${source.netBudget.toLocaleString()}).`,
        severity: ValidationIssueSeverity.error,
      });
    }

    let required: RequiredApprovalLevel = RequiredApprovalLevelValue.none;
    if (source && proposal.amount > 0) {
      const pct = proposal.amount / source.netBudget;
      if (pct > this.ctx.terms.maxUnapprovedReallocation) {
        required = RequiredApprovalLevelValue.reallocation;
        warnings.push({
          code: ValidationIssueCode.REALLOCATION_THRESHOLD,
          message: `Move is ${(pct * 100).toFixed(1)}% of ${source.ioLineCode} budget — exceeds ${(this.ctx.terms.maxUnapprovedReallocation * 100).toFixed(0)}% unapproved threshold.`,
          severity: ValidationIssueSeverity.warning,
        });
      }
    }

    const targetRow = pacing.find((p) => p.ioLineCode === proposal.targetLine);
    const targetBudget = targetRow?.netBudget ?? target?.netBudget ?? 0;

    if (
      isRetargetingLine(proposal.targetLine, this.ctx.lineItems) &&
      this.ctx.terms.retargetingCap !== undefined
    ) {
      const cap = this.ctx.terms.retargetingCap;
      const budgetAfter = targetBudget + proposal.amount;
      if (budgetAfter > cap) {
        errors.push({
          code: ValidationIssueCode.RETARGETING_CAP,
          message: `${proposal.targetLine} budget would become ${formatUsdWhole(budgetAfter)}; the retargeting cap (clause 5) is ${formatUsdWhole(cap)}. At most ${formatUsdWhole(Math.max(cap - targetBudget, 0))} can move in.`,
          severity: ValidationIssueSeverity.error,
        });
      } else if (budgetAfter > cap * 0.9) {
        warnings.push({
          code: ValidationIssueCode.RETARGETING_CAP_APPROACHING,
          message: `${proposal.targetLine} budget would be ${formatUsdWhole(budgetAfter)}, close to the ${formatUsdWhole(cap)} retargeting cap.`,
          severity: ValidationIssueSeverity.warning,
        });
      }
    }

    if (
      target &&
      targetRow?.status === PacingStatus.behind &&
      proposal.amount > 0
    ) {
      const p = projectLine(target, targetRow, targetBudget);
      const needed = requiredDailyRate(targetRow, p, targetBudget + proposal.amount);
      if (p.dailyRunRate > 0 && p.remainingDays > 0) {
        warnings.push({
          code: ValidationIssueCode.TARGET_UNDER_PACING,
          message: `${proposal.targetLine} is already ${Math.abs(targetRow.variancePct * 100).toFixed(0)}% behind. After this move it needs ${formatUsdWhole(needed)}/day for the last ${p.remainingDays} days vs ${formatUsdWhole(p.dailyRunRate)}/day now (${(needed / p.dailyRunRate).toFixed(1)}x). Confirm traders can deliver it.`,
          severity: ValidationIssueSeverity.warning,
        });
      }
    }

    const sourceRow = pacing.find((p) => p.ioLineCode === proposal.sourceLine);
    if (source && sourceRow && proposal.amount > 0) {
      const budgetAfter = sourceRow.netBudget - proposal.amount;
      const p = projectLine(source, sourceRow, budgetAfter);
      if (p.exhaustsOn && p.exhaustsOn < source.flightEnd) {
        const needed = requiredDailyRate(sourceRow, p, budgetAfter);
        warnings.push({
          code: ValidationIssueCode.SOURCE_RUNS_OUT_EARLY,
          message: `After this move ${source.ioLineCode} has ${formatUsdWhole(Math.max(budgetAfter - sourceRow.spendToDate, 0))} left. At ${formatUsdWhole(p.dailyRunRate)}/day it runs out around ${p.exhaustsOn}, before the flight ends ${source.flightEnd}. Traders need to slow it to ${formatUsdWhole(needed)}/day, or move less.`,
          severity: ValidationIssueSeverity.warning,
        });
      }
    }

    const approval = buildApprovalBlock({
      required,
      terms: this.ctx.terms,
      contacts: this.ctx.contacts,
      accountTeam: this.ctx.accountTeam,
      asOfRunDate,
      threadEmails: proposal.threadEmails,
      writtenApproval: proposal.writtenApprovalContactId
        ? {
            contactId: proposal.writtenApprovalContactId,
            evidenceRef: proposal.emailId ?? "email",
          }
        : undefined,
      availabilityEmails: proposal.availabilityEmails,
    });

    const ok =
      errors.length === 0 && (syntheticSender || senderEligible);

    return {
      ok,
      errors,
      warnings,
      requiredApproval: required,
      approval,
    };
  }
}

function findLine(
  items: IoLineItem[],
  code?: string,
): IoLineItem | undefined {
  if (!code) return undefined;
  return items.find((l) => l.ioLineCode === code);
}