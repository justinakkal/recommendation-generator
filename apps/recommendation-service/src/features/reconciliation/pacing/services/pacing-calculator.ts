import {
  DataQualityFlagCode,
  PacingStatus as PacingStatusValue,
  type DataQualityFlag,
  type IoLineItem,
  type IoTerms,
  type PacingRow,
  type PacingStatus,
} from "@recommendation-generator/contracts";
import { formatUsdWhole } from "../../ingest/functions/money.js";
import {
  aggregateLineSpend,
  type MappingResult,
} from "../../mapping/functions/entity-mapper.js";
import { isRetargetingLine } from "../../../run-engine/policy/functions/retargeting.js";
import { projectLine } from "../functions/projection.js";

export interface PacingInput {
  asOfDate: string;
  lineItems: IoLineItem[];
  terms: IoTerms;
  mapping: MappingResult;
  extraFlags?: DataQualityFlag[];
}

/**
 * Even flight pacing with ±tolerance band from io_terms.pacing_tolerance.
 */
export function calculatePacing(input: PacingInput): PacingRow[] {
  const { asOfDate, lineItems, terms, mapping, extraFlags = [] } = input;

  return lineItems.map((li) => {
    const agg = aggregateLineSpend(mapping.byLine.get(li.ioLineCode));
    const spendAsOf = agg.asOfDate || asOfDate;
    const expected = evenFlightExpected(
      li.netBudget,
      li.flightStart,
      li.flightEnd,
      spendAsOf,
    );
    const variancePct =
      expected > 0 ? (agg.spend - expected) / expected : 0;
    const status = pacingStatus(variancePct, terms.pacingTolerance);
    const lineFlags = [
      ...mapping.flags.filter(
        (f) =>
          f.entityName?.includes(li.ioLineCode) ||
          mapping.byLine
            .get(li.ioLineCode)
            ?.some(
              (e) =>
                e.provisional &&
                f.code === DataQualityFlagCode.PROVISIONAL_FUZZY_MAP,
            ),
      ),
      ...extraFlags.filter((f) => f.entityName?.includes(li.ioLineCode)),
    ];

    const row: PacingRow = {
      ioLineCode: li.ioLineCode,
      channel: li.channel,
      netBudget: li.netBudget,
      spendToDate: agg.spend,
      expectedSpend: round2(expected),
      variancePct: round4(variancePct),
      impressions: agg.impressions || undefined,
      status,
      spendAsOfDate: spendAsOf,
      flags: lineFlags,
    };
    row.flags.push(...projectionFlags(li, row, terms));
    return row;
  });
}

function projectionFlags(
  li: IoLineItem,
  row: PacingRow,
  terms: IoTerms,
): DataQualityFlag[] {
  const p = projectLine(li, row);
  const flags: DataQualityFlag[] = [];

  if (row.status === PacingStatusValue.ahead && p.exhaustsOn) {
    flags.push({
      code: DataQualityFlagCode.BUDGET_EXHAUSTS_EARLY,
      message: `At ${formatUsdWhole(p.dailyRunRate)}/day ${li.ioLineCode} runs out of budget around ${p.exhaustsOn}, before the flight ends ${li.flightEnd}. Traders should slow it down, or budget has to move in.`,
      amount: p.projectedSpend - li.netBudget,
    });
    if (
      isRetargetingLine(li.ioLineCode, [li]) &&
      terms.retargetingCap !== undefined
    ) {
      const headroom = Math.max(terms.retargetingCap - li.netBudget, 0);
      flags.push({
        code: DataQualityFlagCode.RETARGETING_CAP_HEADROOM,
        message: `Retargeting cap is ${formatUsdWhole(terms.retargetingCap)} (clause 5), so ${li.ioLineCode} can take at most ${formatUsdWhole(headroom)} more budget.`,
        amount: headroom,
      });
    }
  }

  if (row.status === PacingStatusValue.behind && p.projectedUnspent > 0) {
    flags.push({
      code: DataQualityFlagCode.PROJECTED_UNDERSPEND,
      message: `At ${formatUsdWhole(p.dailyRunRate)}/day ${li.ioLineCode} finishes around ${formatUsdWhole(p.projectedSpend)}, leaving about ${formatUsdWhole(p.projectedUnspent)} unspent, which isn't billed (clause 7). Needs trader optimization or a budget move.`,
      amount: p.projectedUnspent,
    });
  }

  return flags;
}

export function evenFlightExpected(
  netBudget: number,
  flightStart: string,
  flightEnd: string,
  asOfDate: string,
): number {
  const start = parseIso(flightStart);
  const end = parseIso(flightEnd);
  const asOf = parseIso(asOfDate);
  const flightDays = daysInclusive(start, end);
  const elapsed = Math.min(
    daysInclusive(start, asOf),
    flightDays,
  );
  if (flightDays <= 0) return 0;
  return netBudget * (elapsed / flightDays);
}

function pacingStatus(
  variancePct: number,
  tolerance: number,
): PacingStatus {
  if (variancePct < -tolerance) return PacingStatusValue.behind;
  if (variancePct > tolerance) return PacingStatusValue.ahead;
  return PacingStatusValue.on_track;
}

function parseIso(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`);
}

function daysInclusive(start: Date, end: Date): number {
  const ms = end.getTime() - start.getTime();
  return Math.floor(ms / 86_400_000) + 1;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}