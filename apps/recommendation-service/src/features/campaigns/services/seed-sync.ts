import fs from "node:fs";
import path from "node:path";
import {
  loadManifest,
  manifestToIngestionJob,
} from "../../index.js";
import { getSeedHealth, seedDemo } from "../../platform/seed/seed-demo.js";
import { getServiceRunStore } from "../../../common/store/run-store.js";
import type { ServiceEnv } from "../../../env.js";

/**
 * Idempotent startup: core seed catalog + service-side ingestion job index.
 */
export async function runStartupSeed(env: ServiceEnv): Promise<void> {
  const store = getServiceRunStore(env.runStoreDir);
  const jobs: Record<string, import("@recommendation-generator/contracts").IngestionJob> =
    {};

  if (fs.existsSync(env.manifestsDir)) {
    for (const file of fs
      .readdirSync(env.manifestsDir)
      .filter((f) => f.endsWith(".json"))) {
      const manifest = loadManifest(path.join(env.manifestsDir, file));
      const job = manifestToIngestionJob(manifest, file);
      jobs[manifest.campaignCode] = job;
    }
  }

  const health = await seedDemo({
    seedDir: env.seedDir,
    runStoreDir: env.runStoreDir,
    manifestsDir: env.manifestsDir,
  });
  store.updateCatalog({
    seedVersion: health.seedVersion,
    campaignCount: health.campaignCount,
    readyJobCount: health.readyJobCount,
    ingestionJobsByCode: jobs,
  });
}