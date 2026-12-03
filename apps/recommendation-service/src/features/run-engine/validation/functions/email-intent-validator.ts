import {
  EmailIntentType,
  ValidationIssueCode,
  ValidationIssueSeverity,
  type EmailIntentCandidate,
  type ValidateEmailIntentResult,
  type ValidationIssue,
} from "@recommendation-generator/contracts";
import type { CampaignContext } from "../../../reconciliation/warehouse/services/campaign-repository.js";
import { getEligibleApprovers } from "../../policy/functions/authority.js";
import { resolveLineFromChannels } from "./resolve-line-from-channel.js";

export function validateEmailIntent(
  ctx: CampaignContext,
  candidate: EmailIntentCandidate,
): ValidateEmailIntentResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  const sender = ctx.contacts.find(
    (c) => c.email === candidate.senderEmail.toLowerCase(),
  );
  if (!sender) {
    warnings.push({
      code: ValidationIssueCode.UNKNOWN_SENDER,
      message: `Sender ${candidate.senderEmail} not in client_contacts for this campaign/account.`,
      severity: ValidationIssueSeverity.warning,
    });
  }

  const eligible = getEligibleApprovers(ctx.contacts, ctx.terms);
  const senderEligible = sender
    ? eligible.some((e) => e.contactId === sender.contactId)
    : false;

  if (candidate.intentType === EmailIntentType.amendment) {
    warnings.push({
      code: ValidationIssueCode.INTENT_AMENDMENT,
      message: "Amendment intent — requires signed IO change, not a budget shift.",
      severity: ValidationIssueSeverity.warning,
    });
  }

  if (candidate.intentType === EmailIntentType.reallocation && !senderEligible) {
    errors.push({
      code: ValidationIssueCode.SENDER_NOT_AUTHORIZED,
      message: "Requester is not an IO-named approver for this campaign.",
      severity: ValidationIssueSeverity.error,
    });
  }

  const resolvedSource = resolveLineFromChannels(
    candidate.sourceLine,
    candidate.channels,
    ctx,
    "source",
  );
  const resolvedTarget = resolveLineFromChannels(
    candidate.targetLine,
    candidate.channels,
    ctx,
    "target",
  );

  if (candidate.intentType === EmailIntentType.reallocation && !resolvedSource) {
    errors.push({
      code: ValidationIssueCode.UNRESOLVED_SOURCE,
      message: "Could not resolve source line from intent.",
      severity: ValidationIssueSeverity.error,
    });
  }
  if (candidate.intentType === EmailIntentType.reallocation && !resolvedTarget) {
    errors.push({
      code: ValidationIssueCode.UNRESOLVED_TARGET,
      message: "Could not resolve target line from intent.",
      severity: ValidationIssueSeverity.error,
    });
  }

  const amount = candidate.amounts[0]?.amount;
  if (
    candidate.intentType === EmailIntentType.reallocation &&
    (!amount || amount <= 0)
  ) {
    errors.push({
      code: ValidationIssueCode.MISSING_AMOUNT,
      message: "Reallocation requires a positive amount.",
      severity: ValidationIssueSeverity.error,
    });
  }

  const resolvedIntent: Partial<EmailIntentCandidate> = {
    ...candidate,
    sourceLine: resolvedSource ?? candidate.sourceLine,
    targetLine: resolvedTarget ?? candidate.targetLine,
  };

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    resolvedIntent,
  };
}