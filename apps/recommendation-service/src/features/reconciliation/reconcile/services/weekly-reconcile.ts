import type { PacingRow } from "@recommendation-generator/contracts";
import { AudioIngestor } from "../../ingest/services/audio-ingestor.js";
import { MetaIngestor } from "../../ingest/services/meta-ingestor.js";
import { TradeDeskIngestor } from "../../ingest/services/trade-desk-ingestor.js";
import type { DeliveryFact, IngestResult } from "../../ingest/models/types.js";
import { mapDeliveryFacts, type MappingResult } from "../../mapping/functions/entity-mapper.js";
import { calculatePacing } from "../../pacing/services/pacing-calculator.js";
import type { RunManifest } from "@recommendation-generator/contracts";
import { CampaignRepository } from "../../warehouse/services/campaign-repository.js";
import { WarehouseSqlite } from "../../warehouse/services/sqlite.js";

export interface ReconcileResult {
  pacing: PacingRow[];
  mapping: MappingResult;
  ingestFlags: IngestResult["flags"];
  facts: DeliveryFact[];
}

/**
 * Full deterministic reconcile for one manifest week.
 */
export function executeManifestReconcile(manifest: RunManifest): ReconcileResult {
  const warehouse = new WarehouseSqlite(manifest.warehouseDb);
  const repo = new CampaignRepository(warehouse);
  const ctx = repo.loadContext(manifest.campaignCode);
  if (!ctx) {
    warehouse.close();
    throw new Error(`Campaign not found: ${manifest.campaignCode}`);
  }

  const ttd = new TradeDeskIngestor();
  const meta = new MetaIngestor();
  const audio = new AudioIngestor();

  const facts: DeliveryFact[] = [];
  const ingestFlags: IngestResult["flags"] = [];

  if (manifest.inputs.tradeDeskCsv) {
    const r = ttd.ingest(manifest.inputs.tradeDeskCsv, manifest.asOfDate);
    facts.push(...r.facts);
    ingestFlags.push(...r.flags);
  }
  if (manifest.inputs.metaCsv) {
    const r = meta.ingest(manifest.inputs.metaCsv, manifest.asOfDate);
    facts.push(...r.facts);
    ingestFlags.push(...r.flags);
  }
  if (manifest.inputs.audioCsv) {
    const r = audio.ingest(manifest.inputs.audioCsv, manifest.asOfDate);
    facts.push(...r.facts);
    ingestFlags.push(...r.flags);
  }

  const mapping = mapDeliveryFacts(
    facts,
    ctx.summary.campaignId,
    warehouse,
  );

  const extraFlags = ingestFlags.map((f) => ({
    code: f.code,
    message: f.message,
    amount: f.amount,
    entityName: f.entityName,
  }));

  const pacing = calculatePacing({
    asOfDate: manifest.asOfDate,
    lineItems: ctx.lineItems,
    terms: ctx.terms,
    mapping,
    extraFlags,
  });

  warehouse.close();

  return { pacing, mapping, ingestFlags, facts };
}