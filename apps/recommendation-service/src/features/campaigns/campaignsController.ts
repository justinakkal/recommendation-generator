import { Hono } from "hono";
import { z } from "zod";
import { IsoDateSchema } from "@recommendation-generator/contracts";
import { listCampaigns } from "./functions/listCampaigns.js";
import { createCampaignRun } from "./functions/createCampaignRun.js";

const CreateRunBodySchema = z
  .object({
    asOfDate: IsoDateSchema.optional(),
    weekEnding: IsoDateSchema.optional(),
  })
  .refine((b) => Boolean(b.asOfDate ?? b.weekEnding), {
    message: "asOfDate or weekEnding is required",
    path: ["asOfDate"],
  });

export function createCampaignRoutes(): Hono {
  const app = new Hono();

  app.get("/campaigns", (c) => {
    const env = c.get("serviceEnv");
    const am = c.get("am");
    const campaigns = listCampaigns(env, am.amEmail);
    return c.json({ campaigns });
  });

  app.post("/campaigns/:code/runs", async (c) => {
    const env = c.get("serviceEnv");
    const am = c.get("am");
    const code = c.req.param("code");
    const body = await c.req.json().catch(() => ({}));
    const parsed = CreateRunBodySchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        { ok: false, errors: parsed.error.flatten() },
        400,
      );
    }

    const asOfDate = parsed.data.asOfDate ?? parsed.data.weekEnding;
    if (!asOfDate) {
      return c.json({ ok: false, message: "asOfDate required" }, 400);
    }

    const result = await createCampaignRun(env, am.amEmail, code, asOfDate);
    if (!result.ok) {
      return c.json({ ok: false, message: result.message }, result.status);
    }
    return c.json({ run: result.run }, 201);
  });

  return app;
}