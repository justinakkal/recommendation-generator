import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../../../..");

/**
 * Resolves seed data directory: `data/seed` in repo, or `SEED_DIR` override.
 */
export function resolveSeedDir(): string {
  const fromEnv = process.env.SEED_DIR;
  if (fromEnv && fs.existsSync(fromEnv)) {
    return path.resolve(fromEnv);
  }

  const inRepo = path.join(REPO_ROOT, "data", "seed");
  if (fs.existsSync(inRepo)) {
    return inRepo;
  }

  throw new Error(
    `Seed data not found. Set SEED_DIR or place data at ${inRepo}`,
  );
}

export function resolveWarehouseDbPath(explicit?: string): string {
  if (explicit) {
    const resolved = path.isAbsolute(explicit)
      ? explicit
      : path.resolve(REPO_ROOT, explicit);
    if (!fs.existsSync(resolved)) {
      throw new Error(`Warehouse DB not found: ${resolved}`);
    }
    return resolved;
  }
  return path.join(resolveSeedDir(), "campaign_reference.db");
}

export function resolveRepoRoot(): string {
  return REPO_ROOT;
}

export function resolveReportPath(filename: string): string {
  const reportsDir = path.join(REPO_ROOT, "reports");
  if (!fs.existsSync(reportsDir)) {
    fs.mkdirSync(reportsDir, { recursive: true });
  }
  return path.join(reportsDir, filename);
}