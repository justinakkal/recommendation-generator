import { Hono } from "hono";
import { PatchRecommendationBodySchema } from "@recommendation-generator/contracts";
import {
  applyApprovedRun,
} from "./functions/applyApprovedRun.js";
import {
  getRunDetail,
  serializeRunDetail,
} from "./functions/getRunDetail.js";
import {
  patchRunRecommendation,
  serializeRunAfterPatch,
} from "./functions/patchRunRecommendation.js";

export function createRunRoutes(): Hono {
  const app = new Hono();

  app.get("/runs/:runId", (c) => {
    const env = c.get("serviceEnv");
    const am = c.get("am");
    const result = getRunDetail(env, am.amEmail, c.req.param("runId"));
    if (!result.ok) {
      return c.json({ ok: false, message: result.message }, result.status);
    }
    return c.json(serializeRunDetail(result.run));
  });

  app.patch("/runs/:runId/recommendations/:id", async (c) => {
    const env = c.get("serviceEnv");
    const am = c.get("am");
    const body = await c.req.json();
    const parsed = PatchRecommendationBodySchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ ok: false, errors: parsed.error.flatten() }, 400);
    }

    const result = patchRunRecommendation(
      env,
      am.amEmail,
      c.req.param("runId"),
      c.req.param("id"),
      parsed.data,
    );
    if (!result.ok) {
      return c.json(
        {
          ok: false,
          message: result.message,
          ...(result.errors ? { errors: result.errors } : {}),
        },
        result.status,
      );
    }
    return c.json(serializeRunAfterPatch(result.run));
  });

  app.post("/runs/:runId/apply", (c) => {
    const env = c.get("serviceEnv");
    const am = c.get("am");
    const result = applyApprovedRun(env, am.amEmail, c.req.param("runId"));
    if (!result.ok) {
      return c.json(
        {
          ok: false,
          message: result.message,
          ...(result.errors ? { errors: result.errors } : {}),
        },
        result.status,
      );
    }
    return c.json({
      ok: true,
      ledger: result.ledger,
      auditEvents: result.auditEvents,
    });
  });

  return app;
}