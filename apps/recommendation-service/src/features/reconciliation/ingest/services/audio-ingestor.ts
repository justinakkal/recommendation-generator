import fs from "node:fs";
import { parse } from "csv-parse/sync";
import { DeliveryPlatform } from "@recommendation-generator/contracts";
import type { PlatformIngestor, IngestResult, DeliveryFact } from "../models/types.js";
import { parseMoney, parseInteger } from "../functions/money.js";

const AGENCY_GROSS_FACTOR = 1.15;

/**
 * Soundwave weekly report — gross incl. 15% agency → net spend.
 */
export class AudioIngestor implements PlatformIngestor {
  ingest(filePath: string, asOfDate: string): IngestResult {
    const content = fs.readFileSync(filePath, "utf8");
    const lines = content.split("\n");
    const csvStart = lines.findIndex((l) => l.startsWith("Week Ending"));
    const csvBody = csvStart >= 0 ? lines.slice(csvStart).join("\n") : content;

    const rows = parse(csvBody, {
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true,
    }) as Array<Record<string, string>>;

    const totals = new Map<string, { gross: number; impressions: number }>();
    let maxWeek = "";

    for (const row of rows) {
      const weekEnding = normalizeWeekEnding(row["Week Ending"]);
      if (!weekEnding || weekEnding === "") continue;
      if (weekEnding > asOfDate) continue;

      const station = row["Station Group"]?.trim();
      if (!station || row.Campaign?.trim() === "Totals") continue;

      const gross = parseMoney(row["Gross Cost (USD, incl. 15% agency commission)"]);
      const impressions = parseInteger(row.Impressions);
      const cur = totals.get(station) ?? { gross: 0, impressions: 0 };
      cur.gross += gross;
      cur.impressions += impressions;
      totals.set(station, cur);
      if (weekEnding > maxWeek) maxWeek = weekEnding;
    }

    const facts: DeliveryFact[] = [];
    for (const [entityName, agg] of totals) {
      facts.push({
        platform: DeliveryPlatform.audio,
        entityName,
        spend: round2(agg.gross / AGENCY_GROSS_FACTOR),
        impressions: agg.impressions,
        asOfDate: maxWeek || asOfDate,
        rawSource: filePath,
      });
    }

    return {
      facts,
      flags: [],
      sourceAsOfDate: maxWeek || asOfDate,
    };
  }
}

function normalizeWeekEnding(raw: string | undefined): string {
  if (!raw) return "";
  const slash = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (slash) {
    return `${slash[3]}-${slash[2]}-${slash[1]}`;
  }
  return raw.slice(0, 10);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}