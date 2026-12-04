/** Scoped stdout logs; optional fields append as key=value for grep-friendly ops. */

export type LogFields = Record<string, string | number | boolean | undefined>;

function formatDetail(detail: unknown): string | undefined {
  if (detail === undefined) return undefined;
  if (detail instanceof Error) return detail.message;
  return String(detail);
}

function formatFields(fields?: LogFields): string {
  if (!fields) return "";
  const parts = Object.entries(fields)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${JSON.stringify(v)}`);
  return parts.length ? ` ${parts.join(" ")}` : "";
}

export function logError(
  scope: string,
  message: string,
  detail?: unknown,
  fields?: LogFields,
): void {
  const suffix = formatDetail(detail);
  const line = suffix
    ? `[${scope}] ${message}: ${suffix}`
    : `[${scope}] ${message}`;
  console.error(`${line}${formatFields(fields)}`);
}

export function logWarn(
  scope: string,
  message: string,
  detail?: unknown,
  fields?: LogFields,
): void {
  const suffix = formatDetail(detail);
  const line = suffix
    ? `[${scope}] ${message}: ${suffix}`
    : `[${scope}] ${message}`;
  console.warn(`${line}${formatFields(fields)}`);
}

export function logInfo(
  scope: string,
  message: string,
  fields?: LogFields,
): void {
  console.log(`[${scope}] ${message}${formatFields(fields)}`);
}