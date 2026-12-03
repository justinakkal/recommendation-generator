/** Parse currency strings like "$2,718.48" or "2,673.80". */
export function parseMoney(value: string): number {
  const cleaned = value.replace(/[$,\s]/g, "").trim();
  const n = Number(cleaned);
  if (Number.isNaN(n)) {
    throw new Error(`Invalid money value: ${value}`);
  }
  return n;
}

export function parseInteger(value: string): number {
  const cleaned = value.replace(/[,\s]/g, "").trim();
  return Number(cleaned);
}

/** Whole-dollar USD for policy / pacing narratives (matches legacy `usd()` helpers). */
export function formatUsdWhole(n: number): string {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}