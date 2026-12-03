import {
  DataQualityFlagCode,
  type DataQualityFlag,
} from "@recommendation-generator/contracts";
import type { DeliveryFact } from "../../ingest/models/types.js";
import type { WarehouseSqlite } from "../../warehouse/services/sqlite.js";

export interface MappedSpend {
  ioLineCode: string;
  entityName: string;
  spend: number;
  impressions: number;
  asOfDate: string;
  provisional: boolean;
  platform: string;
}

export interface MappingResult {
  byLine: Map<string, MappedSpend[]>;
  unmappedSpend: number;
  flags: DataQualityFlag[];
}

/**
 * Joins delivery facts to IO lines via platform_line_item_map.
 * Applies plan defaults: exclude unmapped, fuzzy OLV provisional, cross-IO exclude.
 */
export function mapDeliveryFacts(
  facts: DeliveryFact[],
  campaignId: number,
  warehouse: WarehouseSqlite,
): MappingResult {
  const mappings = warehouse.getPlatformMappings(campaignId);
  const byEntity = new Map(
    mappings.map((m) => [m.platformEntityName, m]),
  );

  const byLine = new Map<string, MappedSpend[]>();
  const flags: DataQualityFlag[] = [];
  let unmappedSpend = 0;

  for (const fact of facts) {
    const exact = byEntity.get(fact.entityName);
    if (exact) {
      appendLine(byLine, exact.ioLineCode, fact, false);
      continue;
    }

    const fuzzy = findFuzzyMatch(fact.entityName, mappings);
    if (fuzzy) {
      appendLine(byLine, fuzzy.ioLineCode, fact, true);
      flags.push({
        code: DataQualityFlagCode.PROVISIONAL_FUZZY_MAP,
        message: `Provisional map: "${fact.entityName}" → suggested "${fuzzy.platformEntityName}" (${fuzzy.ioLineCode}). Confirm with trader.`,
        amount: fact.spend,
        entityName: fact.entityName,
      });
      continue;
    }

    const otherIo = warehouse.findMappingOwnerCampaign(
      fact.entityName,
      campaignId,
    );
    if (otherIo) {
      flags.push({
        code: DataQualityFlagCode.OTHER_IO_MAPPED,
        message: `Excluded spend for "${fact.entityName}" — maps to ${otherIo.campaignCode} ${otherIo.ioLineCode}, not this campaign.`,
        amount: fact.spend,
        entityName: fact.entityName,
      });
      continue;
    }

    unmappedSpend += fact.spend;
    flags.push({
      code: DataQualityFlagCode.UNMAPPED_SPEND,
      message: `Unmapped spend excluded from pacing: ${fact.entityName}`,
      amount: fact.spend,
      entityName: fact.entityName,
    });
  }

  return { byLine, unmappedSpend, flags };
}

function appendLine(
  byLine: Map<string, MappedSpend[]>,
  ioLineCode: string,
  fact: DeliveryFact,
  provisional: boolean,
): void {
  const list = byLine.get(ioLineCode) ?? [];
  list.push({
    ioLineCode,
    entityName: fact.entityName,
    spend: fact.spend,
    impressions: fact.impressions,
    asOfDate: fact.asOfDate,
    provisional,
    platform: fact.platform,
  });
  byLine.set(ioLineCode, list);
}

function findFuzzyMatch(
  entityName: string,
  mappings: ReturnType<WarehouseSqlite["getPlatformMappings"]>,
): (typeof mappings)[number] | null {
  for (const m of mappings) {
    if (!m.isActive) continue;
    const mapName = m.platformEntityName;
    if (mapName.startsWith(entityName) || entityName.startsWith(mapName)) {
      return m;
    }
    const a = entityName.replace(/_/g, "").toLowerCase();
    const b = mapName.replace(/_/g, "").toLowerCase();
    if (a.length >= 8 && b.startsWith(a)) return m;
    if (b.length >= 8 && a.startsWith(b.slice(0, -1))) return m;
  }
  return null;
}

export function aggregateLineSpend(
  entries: MappedSpend[] | undefined,
): { spend: number; impressions: number; asOfDate: string } {
  if (!entries?.length) {
    return { spend: 0, impressions: 0, asOfDate: "" };
  }
  let spend = 0;
  let impressions = 0;
  let asOfDate = "";
  for (const e of entries) {
    spend += e.spend;
    impressions += e.impressions;
    if (e.asOfDate > asOfDate) asOfDate = e.asOfDate;
  }
  return {
    spend: round2(spend),
    impressions,
    asOfDate,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}