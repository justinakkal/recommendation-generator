import {
  EmailExtractOutputSchema,
  type EmailExtractOutput,
} from "@recommendation-generator/contracts";

export interface ParsedEmailLike {
  id: string;
  fromName: string;
  fromEmail: string;
  to: string[];
  cc: string[];
  sentDate: string;
  subject: string;
  body: string;
}

export type ExtractEmailIntentResult = {
  candidate: EmailExtractOutput["candidate"];
  availability: EmailExtractOutput["availabilityStatements"];
};

/**
 * Calls agent-gateway to extract EmailIntentCandidate (no validation here).
 */
export async function extractEmailIntent(
  baseUrl: string,
  email: ParsedEmailLike,
): Promise<ExtractEmailIntentResult> {
  const url = `${baseUrl}/extract/email`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      messageId: email.id,
      from: `${email.fromName} <${email.fromEmail}>`,
      to: email.to.join(", "),
      subject: email.subject,
      sentAt: email.sentDate,
      bodyText: email.body,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `agent-gateway extract failed (${response.status}): ${text}`,
    );
  }

  const payload: unknown = await response.json();
  const parsed = EmailExtractOutputSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error(
      `agent-gateway response invalid: ${parsed.error.message}`,
    );
  }

  return {
    candidate: parsed.data.candidate,
    availability: parsed.data.availabilityStatements,
  };
}