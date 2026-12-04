import fs from "node:fs";
import path from "node:path";
import {
  RunCatalogSliceSchema,
  RunStoreFileSchema,
  StoredWeeklyRunSchema,
  type Recommendation,
  type RunCatalogSlice,
  type RunFlag,
  type StoredWeeklyRun,
} from "@recommendation-generator/contracts";
import { logError, logInfo } from "@recommendation-generator/logging";

export type { RunFlag, StoredWeeklyRun };

const CATALOG_FILE = "run-catalog.json";
const LEGACY_FILE = "service-runs.json";

const DEFAULT_CATALOG: RunCatalogSlice = { ingestionJobsByCode: {} };

export function runFileName(campaignId: number, runId: string): string {
  return `${campaignId}_${runId}.json`;
}

export class ServiceRunStore {
  constructor(private readonly dir: string) {}

  private catalogPath(): string {
    return path.join(this.dir, CATALOG_FILE);
  }

  private runPath(campaignId: number, runId: string): string {
    return path.join(this.dir, runFileName(campaignId, runId));
  }

  private ensureDir(): void {
    fs.mkdirSync(this.dir, { recursive: true });
  }

  private migrateLegacyFileIfPresent(): void {
    const legacyPath = path.join(this.dir, LEGACY_FILE);
    if (!fs.existsSync(legacyPath)) return;
    let raw: unknown;
    try {
      raw = JSON.parse(fs.readFileSync(legacyPath, "utf8"));
    } catch {
      return;
    }
    const parsed = RunStoreFileSchema.safeParse(raw);
    if (!parsed.success) return;

    this.ensureDir();
    this.writeCatalog(parsed.data.catalog);
    for (const run of Object.values(parsed.data.runs)) {
      this.writeRunFile(run);
    }
    fs.unlinkSync(legacyPath);
    logInfo("run-store", `migrated legacy ${LEGACY_FILE} to per-run files`);
  }

  private readCatalog(): RunCatalogSlice {
    this.migrateLegacyFileIfPresent();
    const catalogPath = this.catalogPath();
    if (!fs.existsSync(catalogPath)) {
      return structuredClone(DEFAULT_CATALOG);
    }
    try {
      const raw = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
      const parsed = RunCatalogSliceSchema.safeParse(raw);
      if (!parsed.success) {
        logError(
          "run-store",
          "catalog failed validation",
          JSON.stringify(parsed.error.flatten()),
        );
        return structuredClone(DEFAULT_CATALOG);
      }
      return parsed.data;
    } catch (err) {
      logError("run-store", "invalid catalog JSON", err);
      return structuredClone(DEFAULT_CATALOG);
    }
  }

  private writeCatalog(catalog: RunCatalogSlice): void {
    this.ensureDir();
    fs.writeFileSync(this.catalogPath(), JSON.stringify(catalog, null, 2));
  }

  private findRunFilePath(runId: string): string | undefined {
    if (!fs.existsSync(this.dir)) return undefined;
    const suffix = `_${runId}.json`;
    for (const name of fs.readdirSync(this.dir)) {
      if (name.endsWith(suffix) && name !== CATALOG_FILE) {
        return path.join(this.dir, name);
      }
    }
    return undefined;
  }

  private readRunFile(filePath: string): StoredWeeklyRun | undefined {
    try {
      const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
      const parsed = StoredWeeklyRunSchema.safeParse(raw);
      if (!parsed.success) {
        logError(
          "run-store",
          `run file failed validation: ${filePath}`,
          JSON.stringify(parsed.error.flatten()),
        );
        return undefined;
      }
      return parsed.data;
    } catch (err) {
      logError("run-store", `invalid run JSON: ${filePath}`, err);
      return undefined;
    }
  }

  private writeRunFile(run: StoredWeeklyRun): void {
    this.ensureDir();
    const filePath = this.runPath(run.campaignId, run.runId);
    fs.writeFileSync(filePath, JSON.stringify(run, null, 2));
  }

  getCatalog(): RunCatalogSlice {
    return this.readCatalog();
  }

  updateCatalog(patch: Partial<RunCatalogSlice>): void {
    const catalog = this.readCatalog();
    this.writeCatalog({ ...catalog, ...patch });
  }

  getRun(runId: string): StoredWeeklyRun | undefined {
    this.migrateLegacyFileIfPresent();
    const filePath = this.findRunFilePath(runId);
    if (!filePath) return undefined;
    return this.readRunFile(filePath);
  }

  saveRun(run: StoredWeeklyRun): void {
    this.writeRunFile(run);
  }

  patchRecommendation(
    runId: string,
    recommendationId: string,
    updater: (rec: Recommendation) => Recommendation,
  ): Recommendation | undefined {
    const filePath = this.findRunFilePath(runId);
    if (!filePath) return undefined;
    const run = this.readRunFile(filePath);
    if (!run) return undefined;
    const idx = run.recommendations.findIndex((r) => r.id === recommendationId);
    if (idx < 0) return undefined;
    run.recommendations[idx] = updater(run.recommendations[idx]!);
    this.writeRunFile(run);
    return run.recommendations[idx];
  }
}

export function getServiceRunStore(runStoreDir: string): ServiceRunStore {
  return new ServiceRunStore(runStoreDir);
}