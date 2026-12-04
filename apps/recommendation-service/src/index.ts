import "./configureNodeConfig.js";

import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { loadEnv } from "./env.js";
import { runStartupSeed } from "./features/campaigns/services/seed-sync.js";
import { logInfo, logWarn } from "@recommendation-generator/logging";

async function main(): Promise<void> {
  const env = loadEnv();

  if (!env.skipSeedOnStartup) {
    try {
      await runStartupSeed(env);
      logInfo("startup", "seed and manifest index complete");
    } catch (err) {
      logWarn("startup", "seed failed", err);
    }
  }

  const app = createApp(env);
  serve({ fetch: app.fetch, port: env.port }, (info) => {
    logInfo("startup", `listening on http://127.0.0.1:${info.port}`);
  });
}

main().catch((err) => {
  logWarn("startup", "fatal", err);
  process.exit(1);
});