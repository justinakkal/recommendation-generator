import fs from "node:fs";
import { parse } from "csv-parse/sync";
import { DeliveryPlatform } from "@recommendation-generator/contracts";
import type { PlatformIngestor, IngestResult, DeliveryFact } from "../models/types.js";
import { parseMoney, parseInteger } from "../functions/money.js";

/**
 * Trade Desk daily pacing CSV → cumulative spend per ad group through asOfDate.
 */
export class TradeDeskIngestor implements PlatformIngestor {
  ingest(filePath: string, asOfDate: string): IngestResult {
    const content = fs.readFileSync(filePath, "utf8");
    const rows = parse(content, {
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true,
    }) as Array<Record<string, string>>;

    const totals = new Map<string, { spend: number; impressions: number }>();

    for (const row of rows) {
      const date = row.Date;
      if (!date || date > asOfDate) continue;
      const adGroup = row["Ad Group"];
      const spend = parseMoney(row["Spend (USD)"]);
      const impressions = parseInteger(row.Impressions);
      const cur = totals.get(adGroup) ?? { spend: 0, impressions: 0 };
      cur.spend += spend;
      cur.impressions += impressions;
      totals.set(adGroup, cur);
    }

    const facts: DeliveryFact[] = [];
    for (const [entityName, agg] of totals) {
      facts.push({
        platform: DeliveryPlatform.trade_desk,
        entityName,
        spend: round2(agg.spend),
        impressions: agg.impressions,
        asOfDate,
        rawSource: filePath,
      });
    }

    return {
      facts,
      flags: [],
      sourceAsOfDate: asOfDate,
    };
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}