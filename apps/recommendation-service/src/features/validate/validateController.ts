import { Hono } from "hono";
import { z } from "zod";
import {
  EmailIntentCandidateSchema,
} from "@recommendation-generator/contracts";
import { validateEmailIntentRequest } from "./functions/validateEmailIntentRequest.js";
import { validateReallocationRequest } from "./functions/validateReallocationRequest.js";

const ValidateEmailIntentBodySchema = z.object({
  campaignCode: z.string(),
  candidate: EmailIntentCandidateSchema,
  emailHeaders: z.record(z.string()).optional(),
});

const ValidateReallocationBodySchema = z.object({
  campaignCode: z.string(),
  sourceLine: z.string(),
  targetLine: z.string(),
  amount: z.number().positive(),
  runId: z.string().min(1),
});

export function createValidateRoutes(): Hono {
  const app = new Hono();

  app.post("/validate/email-intent", async (c) => {
    const env = c.get("serviceEnv");
    const am = c.get("am");
    const body = await c.req.json();
    const parsed = ValidateEmailIntentBodySchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ ok: false, errors: parsed.error.flatten() }, 400);
    }
    const result = await validateEmailIntentRequest(env, am.amEmail, parsed.data);
    if (!result.ok) {
      return c.json(result.body, result.status as 403 | 404);
    }
    return c.json(result.body, result.status as 200 | 422);
  });

  app.post("/validate/reallocation", async (c) => {
    const env = c.get("serviceEnv");
    const am = c.get("am");
    const body = await c.req.json();
    const parsed = ValidateReallocationBodySchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ ok: false, errors: parsed.error.flatten() }, 400);
    }
    const result = await validateReallocationRequest(env, am.amEmail, parsed.data);
    if (!result.ok) {
      return c.json(result.body, result.status as 403 | 404);
    }
    return c.json(result.body, result.status as 200 | 422);
  });

  return app;
}