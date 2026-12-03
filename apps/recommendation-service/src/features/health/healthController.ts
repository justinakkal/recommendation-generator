import { Hono } from "hono";
import { getSeedHealth } from "../platform/seed/seed-demo.js";
import { getServiceRunStore } from "../../common/store/run-store.js";

export function createHealthRoutes(): Hono {
  const app = new Hono();

  app.get("/health", (c) => {
    const env = c.get("serviceEnv");
    const seed = getSeedHealth(env.runStoreDir);
    const catalog = getServiceRunStore(env.runStoreDir).getCatalog();
    return c.json({
      status: "ok",
      service: "recommendation-service",
      ...seed,
      seedVersion: catalog.seedVersion ?? seed.seedVersion,
    });
  });

  return app;
}