/**
 * Public domain API barrel — HTTP apps import from here; avoid deep paths.
 */
export { resolveCorePaths } from "../common/config/corePaths.js";
export {
  resolveSeedDir,
  resolveWarehouseDbPath,
  resolveReportPath,
} from "../common/config/paths.js";

export { WarehouseSqlite } from "./reconciliation/warehouse/services/sqlite.js";
export { CampaignRepository } from "./reconciliation/warehouse/services/campaign-repository.js";
export { seedDemo, getSeedHealth } from "./platform/seed/seed-demo.js";

export { TradeDeskIngestor } from "./reconciliation/ingest/services/trade-desk-ingestor.js";
export { MetaIngestor } from "./reconciliation/ingest/services/meta-ingestor.js";
export { AudioIngestor } from "./reconciliation/ingest/services/audio-ingestor.js";
export { EmailIngestor } from "./reconciliation/ingest/services/email-ingestor.js";

export {
  mapDeliveryFacts,
  aggregateLineSpend,
} from "./reconciliation/mapping/functions/entity-mapper.js";
export {
  calculatePacing,
  evenFlightExpected,
} from "./reconciliation/pacing/services/pacing-calculator.js";
export { PolicyEngine } from "./run-engine/policy/services/policy-engine.js";
export { buildApprovalBlock } from "./run-engine/policy/services/approval-routing.js";

export {
  validateEmailIntent,
  validateReallocation,
} from "./run-engine/validation/services/validation.js";

export { buildRecommendations } from "./run-engine/recommendations/services/recommendation-builder.js";

export {
  applyRecommendationsToLedger,
  ledgerFromLineItems,
  markRecommendationsExecuted,
} from "./run-engine/apply/services/apply-approved.js";

export {
  loadManifest,
  manifestToIngestionJob,
} from "./reconciliation/manifest/services/run-manifest.js";

export { executeManifestReconcile } from "./reconciliation/reconcile/services/weekly-reconcile.js";