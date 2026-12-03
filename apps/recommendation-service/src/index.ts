import "./configureNodeConfig.js";

import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { loadEnv } from "./env.js";
import { runStartupSeed } from "./features/campaigns/services/seed-sync.js";

async function main(): Promise<void> {
  const env = loadEnv();

  if (!env.skipSeedOnStartup) {
    try {
      await runStartupSeed(env);
      console.info("[startup] seed + manifest index complete");
    } catch (err) {
      console.warn("[startup] seed failed", err);
    }
  }

  const app = createApp(env);
  serve({ fetch: app.fetch, port: env.port }, (info) => {
    console.info(
      `recommendation-service listening on http://127.0.0.1:${info.port}`,
    );
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});