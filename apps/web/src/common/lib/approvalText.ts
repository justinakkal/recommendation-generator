import type { ApprovalBlock, Recommendation } from "@recommendation-generator/contracts";

/** Plain-language lines derived only from API approval fields (no extra policy). */
export function approvalSummaryLines(approval: ApprovalBlock): string[] {
  const lines: string[] = [];
  lines.push(
    `Required approval level: ${approval.required.replaceAll("_", " ")}.`,
  );
  lines.push(`Approval status: ${approval.status.replaceAll("_", " ")}.`);

  if (approval.satisfiedBy) {
    const { contactId, evidenceRef } = approval.satisfiedBy;
    const who =
      approval.suggestedApprovers.find((a) => a.contactId === contactId)
        ?.fullName ?? `contact #${contactId}`;
    lines.push(`Written approval on file from ${who} (email ${evidenceRef}).`);
  }

  for (const approver of approval.suggestedApprovers) {
    const avail = approver.available ? "available" : "unavailable";
    const thread = approver.onThread ? "on thread" : "not on thread";
    lines.push(
      `${approver.fullName}: ${avail}, ${thread}. ${approver.reason}`,
    );
  }

  if (approval.escalation) {
    const names = approval.escalation.to.map((t) => t.fullName).join(", ");
    lines.push(`Escalation: ${names}. ${approval.escalation.reason}`);
  }

  return lines;
}

export function recommendationTitle(rec: Recommendation): string {
  const parts: string[] = [rec.type.replaceAll("_", " ")];
  if (rec.sourceLine || rec.targetLine) {
    parts.push(
      [rec.sourceLine, rec.targetLine].filter(Boolean).join(" → "),
    );
  }
  if (rec.amount !== undefined) {
    parts.push(`$${rec.amount.toLocaleString("en-US")}`);
  }
  return parts.join(" · ");
}