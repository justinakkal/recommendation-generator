import {
  EmailExtractOutputSchema,
  ExtractAvailabilityStatementSchema,
  ExtractedEmailIntentSchema,
  type EmailExtractOutput,
} from '@recommendation-generator/contracts';

const AMOUNT_ROLES = new Set([
  'source',
  'target',
  'total',
  'unspecified',
] as const);

function stripMarkdownFences(text: string): string {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fence ? fence[1].trim() : text.trim();
}

function normalizeAmounts(raw: unknown): unknown[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((entry) => {
    if (typeof entry !== 'object' || entry === null) {
      return entry;
    }
    const amount = entry as Record<string, unknown>;
    const role = amount.role;
    if (typeof role === 'string' && !AMOUNT_ROLES.has(role as 'source')) {
      delete (amount as { role?: string }).role;
    }
    return amount;
  });
}

function normalizeCandidateShape(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) {
    return raw;
  }
  const c = raw as Record<string, unknown>;
  return {
    ...c,
    amounts: normalizeAmounts(c.amounts),
  };
}

function normalizeAvailabilityStatement(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) {
    return raw;
  }
  const row = raw as Record<string, unknown>;
  const span = row.evidenceSpan;
  if (typeof span === 'string') {
    return { ...row, evidenceSpan: { text: span } };
  }
  return row;
}

function resolveCandidateRoot(parsed: Record<string, unknown>): unknown {
  if (parsed.candidate) {
    return parsed.candidate;
  }
  const candidates = parsed.candidates;
  if (Array.isArray(candidates) && candidates.length > 0) {
    return candidates[0];
  }
  return parsed;
}

export function parseExtractModelJson(text: string): EmailExtractOutput {
  const trimmed = stripMarkdownFences(text);
  const jsonStart = trimmed.indexOf('{');
  const jsonEnd = trimmed.lastIndexOf('}');
  if (jsonStart === -1 || jsonEnd === -1) {
    throw new Error('Model response did not contain JSON object');
  }
  const slice = trimmed.slice(jsonStart, jsonEnd + 1);
  const parsed = JSON.parse(slice) as Record<string, unknown>;

  const candidate = normalizeCandidateShape(resolveCandidateRoot(parsed));
  const availabilityStatements = Array.isArray(parsed.availabilityStatements)
    ? parsed.availabilityStatements.map((a) =>
        ExtractAvailabilityStatementSchema.parse(
          normalizeAvailabilityStatement(a),
        ),
      )
    : [];

  return EmailExtractOutputSchema.parse({
    candidate: ExtractedEmailIntentSchema.parse(candidate),
    availabilityStatements,
  });
}