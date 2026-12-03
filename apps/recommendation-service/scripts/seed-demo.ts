/**
 * CLI entry: run before recommendation-service listens (local dev + Docker).
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { seedDemo } from "../src/features/platform/seed/seed-demo.js";

export const SEED_DEMO_VERSION = "0.1.0-demo" as const;

const isMain =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (isMain) {
  seedDemo()
    .then((result) => {
      console.info("[seed-demo]", result);
      if (!result.ok) {
        process.exit(1);
      }
    })
    .catch((err: unknown) => {
      console.error("[seed-demo] failed", err);
      process.exit(1);
    });
}

export { seedDemo };