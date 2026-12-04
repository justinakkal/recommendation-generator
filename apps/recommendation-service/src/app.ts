import { Hono } from "hono";
import { cors } from "hono/cors";
import type { ServiceEnv } from "./env.js";
import { amContextMiddleware } from "./common/middleware/am-context.js";
import { createHealthRoutes } from "./features/health/healthController.js";
import { createCampaignRoutes } from "./features/campaigns/campaignsController.js";
import { createRunRoutes } from "./features/runs/runsController.js";
import { createValidateRoutes } from "./features/validate/validateController.js";
import { logError, requestLogMiddleware } from "@recommendation-generator/logging";

export function createApp(env: ServiceEnv): Hono {
  const app = new Hono();

  app.use("*", requestLogMiddleware());
  app.use("*", cors());
  app.use("*", async (c, next) => {
    c.set("serviceEnv", env);
    await next();
  });
  app.use("*", amContextMiddleware(env.defaultAmEmail));

  app.route("/", createHealthRoutes());
  app.route("/", createCampaignRoutes());
  app.route("/", createRunRoutes());
  app.route("/", createValidateRoutes());

  app.notFound((c) => c.json({ ok: false, message: "Not found" }, 404));

  app.onError((err, c) => {
    logError("http", "unhandled error", err);
    return c.json(
      { ok: false, message: err.message ?? "Internal server error" },
      500,
    );
  });

  return app;
}