import type { IoLineItem, PacingRow } from "@recommendation-generator/contracts";

export interface LineProjection {
  elapsedDays: number;
  remainingDays: number;
  dailyRunRate: number;
  /** Spend by flight end if the current daily run rate holds (uncapped by budget). */
  projectedSpend: number;
  /** Budget left unspent at flight end at the current run rate (0 if it runs out). */
  projectedUnspent: number;
  /** Date the line runs out of budget at the current run rate, if before flight end. */
  exhaustsOn?: string;
}

/**
 * Straight-line projection from the line's own spend-to-date run rate.
 */
export function projectLine(
  line: IoLineItem,
  row: PacingRow,
  budget = line.netBudget,
): LineProjection {
  const start = parseIso(line.flightStart);
  const end = parseIso(line.flightEnd);
  const asOf = parseIso(row.spendAsOfDate);
  const flightDays = daysInclusive(start, end);
  const elapsedDays = Math.min(Math.max(daysInclusive(start, asOf), 0), flightDays);
  const remainingDays = flightDays - elapsedDays;
  const dailyRunRate = elapsedDays > 0 ? row.spendToDate / elapsedDays : 0;
  const projectedSpend = row.spendToDate + dailyRunRate * remainingDays;

  let exhaustsOn: string | undefined;
  if (dailyRunRate > 0 && projectedSpend > budget) {
    const daysLeft = Math.max(budget - row.spendToDate, 0) / dailyRunRate;
    const d = new Date(asOf);
    d.setUTCDate(asOf.getUTCDate() + Math.ceil(daysLeft));
    exhaustsOn = d.toISOString().slice(0, 10);
  }

  return {
    elapsedDays,
    remainingDays,
    dailyRunRate: round2(dailyRunRate),
    projectedSpend: round2(projectedSpend),
    projectedUnspent: round2(Math.max(budget - projectedSpend, 0)),
    exhaustsOn,
  };
}

/** Daily spend the line needs for the rest of the flight to deliver `budget`. */
export function requiredDailyRate(
  row: PacingRow,
  projection: LineProjection,
  budget: number,
): number {
  if (projection.remainingDays <= 0) return 0;
  return round2(Math.max(budget - row.spendToDate, 0) / projection.remainingDays);
}

function parseIso(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`);
}

function daysInclusive(start: Date, end: Date): number {
  return Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
