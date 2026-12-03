import type { EmailIntentCandidate } from "@recommendation-generator/contracts";

/** From, To, and Cc — deduped case-insensitively. */
export function emailThreadParticipants(
  intent: Pick<EmailIntentCandidate, "senderEmail" | "toEmails" | "ccEmails">,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [
    intent.senderEmail,
    ...intent.toEmails,
    ...intent.ccEmails,
  ]) {
    const key = raw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(raw);
  }
  return out;
}