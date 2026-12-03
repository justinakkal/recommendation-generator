import type { EmailExtractInput } from '@recommendation-generator/contracts';

const EMAIL_ADDR = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

/**
 * Redacts direct identifiers before any third-party model call.
 * Keeps business intent text; strips routable email addresses.
 */
export function redactForLlm(input: EmailExtractInput): EmailExtractInput {
  const redactHeader = (value: string): string =>
    value.replace(EMAIL_ADDR, '[redacted-email]');

  return {
    ...input,
    from: redactHeader(input.from),
    to: redactHeader(input.to),
    bodyText: input.bodyText.replace(EMAIL_ADDR, '[redacted-email]'),
  };
}