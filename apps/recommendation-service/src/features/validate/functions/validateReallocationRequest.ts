import type { ServiceEnv } from "../../../env.js";
import { validateReallocation } from "../../run-engine/validation/services/validation.js";
import { resolveCampaignAccess } from "../../campaigns/functions/am-access.js";

export async function validateReallocationRequest(
  env: ServiceEnv,
  amEmail: string,
  input: {
    campaignCode: string;
    sourceLine: string;
    targetLine: string;
    amount: number;
    runId: string;
  },
) {
  const access = resolveCampaignAccess(env, amEmail, input.campaignCode);
  if (!access.allowed) {
    return {
      ok: false as const,
      status: access.reason === "not_found" ? 404 : 403,
      body: {
        ok: false,
        message:
          access.reason === "not_found" ? "Campaign not found" : "Forbidden",
      },
    };
  }
  if (!input.runId) {
    return {
      ok: false as const,
      status: 400,
      body: {
        ok: false,
        message: "runId is required to validate reallocation against a weekly run.",
      },
    };
  }

  const result = validateReallocation({
    campaignCode: input.campaignCode,
    sourceLine: input.sourceLine,
    targetLine: input.targetLine,
    amount: input.amount,
    runId: input.runId,
    runStoreDir: env.runStoreDir,
  });
  return {
    ok: true as const,
    status: result.ok ? 200 : 422,
    body: result,
  };
}