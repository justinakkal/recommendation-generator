#!/usr/bin/env node
/**
 * Wipes RUN_STORE_DIR (run files + catalog) and re-runs seed.
 * Docker: `npm run demo:reset` runs `docker compose down -v` first to drop the `run_store` volume.
 */
import { rmSync, mkdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const runStore = process.env.RUN_STORE_DIR ?? path.join(root, "data", "runs");

if (existsSync(runStore)) {
  rmSync(runStore, { recursive: true, force: true });
}
mkdirSync(runStore, { recursive: true });

const seed = spawnSync("npm", ["run", "seed"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, RUN_STORE_DIR: runStore },
});
process.exit(seed.status ?? 1);