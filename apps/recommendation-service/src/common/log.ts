/** Narrow stderr helpers so a future logger can replace one module. */
export function logError(scope: string, message: string, detail?: unknown): void {
  const suffix =
    detail instanceof Error
      ? detail.message
      : detail !== undefined
        ? String(detail)
        : undefined;
  console.error(suffix ? `[${scope}] ${message}: ${suffix}` : `[${scope}] ${message}`);
}

export function logWarn(scope: string, message: string, detail?: string): void {
  console.warn(detail ? `[${scope}] ${message}: ${detail}` : `[${scope}] ${message}`);
}

export function logInfo(scope: string, message: string): void {
  console.log(`[${scope}] ${message}`);
}