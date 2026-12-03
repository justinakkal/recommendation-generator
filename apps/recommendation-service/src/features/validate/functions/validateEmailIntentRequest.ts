import type { EmailIntentCandidate } from "@recommendation-generator/contracts";
import type { ServiceEnv } from "../../../env.js";
import { validateEmailIntent } from "../../run-engine/validation/services/validation.js";
import { resolveCampaignAccess } from "../../campaigns/functions/am-access.js";

export async function validateEmailIntentRequest(
  env: ServiceEnv,
  amEmail: string,
  input: {
    campaignCode: string;
    candidate: EmailIntentCandidate;
    emailHeaders?: Record<string, string>;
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
  const result = validateEmailIntent({
    campaignCode: input.campaignCode,
    candidate: input.candidate,
    emailHeaders: input.emailHeaders,
  });
  return {
    ok: true as const,
    status: result.ok ? 200 : 422,
    body: result,
  };
}