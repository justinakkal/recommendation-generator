import fs from "node:fs";
import { parse } from "csv-parse/sync";
import {
  DataQualityFlagCode,
  DeliveryPlatform,
} from "@recommendation-generator/contracts";
import type { PlatformIngestor, IngestResult, DeliveryFact } from "../models/types.js";

const ALWAYS_ON_MARKER = "Always-On";

/**
 * Meta weekly export. Excludes Always-On rows mapped to another IO (per plan default).
 */
export class MetaIngestor implements PlatformIngestor {
  ingest(filePath: string, asOfDate: string): IngestResult {
    const content = fs.readFileSync(filePath, "utf8");
    const rows = parse(content, {
      columns: true,
      skip_empty_lines: true,
    }) as Array<Record<string, string>>;

    const flags: IngestResult["flags"] = [];
    const totals = new Map<string, { spend: number; impressions: number }>();
    let maxEnd = "";

    for (const row of rows) {
      const reportingEnds = row["Reporting ends"];
      if (reportingEnds > asOfDate) continue;

      if (
        row["Campaign name"]?.includes(ALWAYS_ON_MARKER) ||
        row["Ad set name"]?.includes(ALWAYS_ON_MARKER)
      ) {
        const spend = Number(row["Amount spent (USD)"]);
        flags.push({
          code: DataQualityFlagCode.META_ALWAYS_ON_EXCLUDED,
          message: `Excluded Meta Always-On spend (${row["Ad set name"]}) — maps to another IO (e.g. HPO-AO26), not this holiday flight.`,
          amount: spend,
          entityName: row["Ad set name"],
        });
        continue;
      }

      const adSet = row["Ad set name"];
      const spend = Number(row["Amount spent (USD)"]);
      const impressions = Number(row.Impressions);
      const cur = totals.get(adSet) ?? { spend: 0, impressions: 0 };
      cur.spend += spend;
      cur.impressions += impressions;
      totals.set(adSet, cur);
      if (reportingEnds > maxEnd) maxEnd = reportingEnds;
    }

    const sourceAsOf = maxEnd || asOfDate;
    const facts: DeliveryFact[] = [];
    for (const [entityName, agg] of totals) {
      facts.push({
        platform: DeliveryPlatform.meta,
        entityName,
        spend: round2(agg.spend),
        impressions: agg.impressions,
        asOfDate: sourceAsOf,
        rawSource: filePath,
      });
    }

    return { facts, flags, sourceAsOfDate: sourceAsOf };
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}