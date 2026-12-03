/**
 * Local dev entry: seed then start API (mirrors Docker compose command).
 */
import { loadEnv } from "../src/env.js";
import { runStartupSeed } from "../src/lib/seed-sync.js";

process.env.SKIP_SEED_ON_STARTUP = "false";
await import("../src/index.ts");