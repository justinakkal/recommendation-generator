import type { ServiceEnv } from "../../../env.js";
import { getServiceRunStore } from "../../../common/store/run-store.js";
import { amCanAccessRun } from "../../campaigns/functions/am-access.js";
import type { StoredWeeklyRun } from "../../../common/store/run-store.js";

export type GetRunResult =
  | { ok: true; run: StoredWeeklyRun }
  | { ok: false; status: 404 | 403; message: string };

export function getRunDetail(
  env: ServiceEnv,
  amEmail: string,
  runId: string,
): GetRunResult {
  const run = getServiceRunStore(env.runStoreDir).getRun(runId);
  if (!run) {
    return { ok: false, status: 404, message: "Run not found" };
  }
  if (!amCanAccessRun(env, amEmail, run)) {
    return { ok: false, status: 403, message: "Forbidden" };
  }
  return { ok: true, run };
}

export function serializeRunDetail(run: StoredWeeklyRun) {
  return {
    runId: run.runId,
    campaignCode: run.campaignCode,
    asOfDate: run.asOfDate,
    status: run.status,
    pacing: run.pacing,
    recommendations: run.recommendations,
    runFlags: run.runFlags ?? [],
    emailIntents: run.emailIntents ?? [],
    ledger: run.ledger,
  };
}