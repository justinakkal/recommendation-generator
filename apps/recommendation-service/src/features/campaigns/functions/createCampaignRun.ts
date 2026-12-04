import type { WeeklyRunStatus } from "@recommendation-generator/contracts";
import type { ServiceEnv } from "../../../env.js";
import {
  createWeeklyRun,
  MissingInputsError,
  MissingManifestError,
} from "../../runs/services/orchestrator.js";
import { resolveCampaignAccess } from "./am-access.js";
import { logInfo, logWarn } from "@recommendation-generator/logging";

export type CreateCampaignRunResult =
  | {
      ok: true;
      run: {
        runId: string;
        campaignCode: string;
        asOfDate: string;
        status: WeeklyRunStatus;
      };
    }
  | {
      ok: false;
      status: 400 | 403 | 404 | 500;
      message: string;
    };

export async function createCampaignRun(
  env: ServiceEnv,
  amEmail: string,
  campaignCode: string,
  asOfDate: string,
): Promise<CreateCampaignRunResult> {
  const access = resolveCampaignAccess(env, amEmail, campaignCode);
  if (!access.allowed) {
    if (access.reason === "not_found") {
      logWarn("runs", "create run denied", undefined, {
        campaignCode,
        status: 404,
      });
      return { ok: false, status: 404, message: "Campaign not found" };
    }
    logWarn("runs", "create run forbidden", undefined, {
      campaignCode,
      status: 403,
    });
    return { ok: false, status: 403, message: "Forbidden" };
  }

  try {
    const run = await createWeeklyRun(env, campaignCode, asOfDate);
    logInfo("runs", "create run ok", {
      runId: run.runId,
      campaignCode,
      asOfDate,
    });
    return {
      ok: true,
      run: {
        runId: run.runId,
        campaignCode: run.campaignCode,
        asOfDate: run.asOfDate,
        status: run.status,
      },
    };
  } catch (err) {
    if (err instanceof MissingManifestError || err instanceof MissingInputsError) {
      logWarn("runs", "create run rejected", err, {
        campaignCode,
        asOfDate,
        status: 400,
      });
      return { ok: false, status: 400, message: err.message };
    }
    const message = err instanceof Error ? err.message : "Run failed";
    logWarn("runs", "create run failed", err, {
      campaignCode,
      asOfDate,
      status: 500,
    });
    return { ok: false, status: 500, message };
  }
}