import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import type { SeedHealth } from "@recommendation-generator/contracts";
import { resolveCorePaths } from "../../../common/config/corePaths.js";
import { getServiceRunStore } from "../../../common/store/run-store.js";

const SEED_VERSION = "0.1.0-demo";

export interface SeedDemoOptions {
  seedDir?: string;
  runStoreDir?: string;
  manifestsDir?: string;
}

export interface SeedDemoResult extends SeedHealth {
  ok: boolean;
  message?: string;
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

function warehouseDbPath(seedDir: string): string {
  return path.join(seedDir, "campaign_reference.db");
}

function countCampaigns(warehousePath: string): number {
  const db = new Database(warehousePath, { readonly: true });
  try {
    const row = db
      .prepare(`SELECT COUNT(*) AS n FROM campaigns`)
      .get() as { n: number };
    return row.n;
  } finally {
    db.close();
  }
}

function countReadyManifestJobs(
  manifestsDir: string,
  seedDir: string,
  warehousePath: string,
): number {
  if (!fs.existsSync(manifestsDir)) {
    return 0;
  }
  const db = new Database(warehousePath, { readonly: true });
  let ready = 0;
  try {
    const files = fs
      .readdirSync(manifestsDir)
      .filter((f) => f.endsWith(".json"));
    for (const file of files) {
      const raw = fs.readFileSync(path.join(manifestsDir, file), "utf8");
      const manifest = JSON.parse(raw) as {
        campaignCode: string;
        inputs: Record<string, string>;
      };
      const exists = db
        .prepare(`SELECT 1 FROM campaigns WHERE campaign_code = ?`)
        .get(manifest.campaignCode);
      if (!exists) continue;

      const allExist = Object.entries(manifest.inputs).every(([key, p]) => {
        if (key === "emailGlob") {
          const dir = path.join(
            seedDir,
            path.dirname(p.replace(/^\.\.\//, "")),
          );
          return fs.existsSync(dir);
        }
        const resolved = path.isAbsolute(p)
          ? p
          : path.join(seedDir, p.replace(/^\.\.\//, ""));
        return fs.existsSync(resolved);
      });
      if (allExist) ready += 1;
    }
  } finally {
    db.close();
  }
  return ready;
}

/**
 * Idempotent demo seed metadata (catalog + job index in `run-catalog.json`).
 */
export async function seedDemo(
  options: SeedDemoOptions = {},
): Promise<SeedDemoResult> {
  const paths = resolveCorePaths();
  const seedDir = options.seedDir ?? paths.seedDir;
  const runStoreDir = options.runStoreDir ?? paths.runStoreDir;
  const manifestsDir = options.manifestsDir ?? paths.manifestsDir;

  ensureDir(runStoreDir);
  const warehousePath = warehouseDbPath(seedDir);
  if (!fs.existsSync(warehousePath)) {
    return {
      ok: false,
      message: `Warehouse not found at ${warehousePath}. Set SEED_DIR.`,
      seedVersion: SEED_VERSION,
      campaignCount: 0,
      readyJobCount: 0,
    };
  }

  const campaignCount = countCampaigns(warehousePath);
  const readyJobCount = countReadyManifestJobs(
    manifestsDir,
    seedDir,
    warehousePath,
  );

  getServiceRunStore(runStoreDir).updateCatalog({
    seedVersion: SEED_VERSION,
    seededAt: new Date().toISOString(),
    campaignCount,
    readyJobCount,
  });

  return {
    ok: true,
    seedVersion: SEED_VERSION,
    campaignCount,
    readyJobCount,
  };
}

export function getSeedHealth(runStoreDir?: string): SeedHealth {
  const paths = resolveCorePaths();
  const catalog = getServiceRunStore(runStoreDir ?? paths.runStoreDir).getCatalog();
  const readyFromJobs = Object.values(catalog.ingestionJobsByCode).filter(
    (j) => j.status === "ready",
  ).length;
  return {
    seedVersion: catalog.seedVersion,
    campaignCount: catalog.campaignCount ?? 0,
    readyJobCount: catalog.readyJobCount ?? readyFromJobs,
  };
}