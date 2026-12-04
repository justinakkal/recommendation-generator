import {
  RecommendationStatus,
  RecommendationType,
  type PatchRecommendationBody,
  type Recommendation,
} from "@recommendation-generator/contracts";
import type { ServiceEnv } from "../../../env.js";
import { getServiceRunStore } from "../../../common/store/run-store.js";
import { amCanAccessRun } from "../../campaigns/functions/am-access.js";
import {
  mergePolicyIntoRecommendation,
  validateRecommendationForRun,
} from "../../validate/services/recommendation-policy.js";
import type { StoredWeeklyRun } from "../../../common/store/run-store.js";
import { logInfo, logWarn } from "@recommendation-generator/logging";

export type PatchRunRecommendationResult =
  | { ok: true; run: StoredWeeklyRun }
  | {
      ok: false;
      status: 400 | 403 | 404;
      message: string;
      errors?: Array<{ message: string }>;
    };

export function patchRunRecommendation(
  env: ServiceEnv,
  amEmail: string,
  runId: string,
  recommendationId: string,
  body: PatchRecommendationBody,
): PatchRunRecommendationResult {
  const store = getServiceRunStore(env.runStoreDir);
  const runBefore = store.getRun(runId);
  if (!runBefore) {
    return { ok: false, status: 404, message: "Run not found" };
  }
  if (!amCanAccessRun(env, amEmail, runBefore)) {
    return { ok: false, status: 403, message: "Forbidden" };
  }

  const existing = runBefore.recommendations.find((r) => r.id === recommendationId);
  if (!existing) {
    return { ok: false, status: 404, message: "Recommendation not found" };
  }

  let next: Recommendation;
  if (body.action === "approve") {
    if (
      existing.type === RecommendationType.blocked ||
      existing.type === RecommendationType.informational
    ) {
      logWarn("review", "approve rejected", undefined, {
        runId,
        recommendationId,
        type: existing.type,
      });
      return {
        ok: false,
        status: 400,
        message: "Blocked or informational recommendations cannot be approved.",
      };
    }
    next = { ...existing, status: RecommendationStatus.approved };
  } else if (body.action === "reject") {
    next = { ...existing, status: RecommendationStatus.rejected };
  } else {
    const candidate: Recommendation = {
      ...existing,
      status: RecommendationStatus.edited,
      amount: body.amount ?? existing.amount,
      sourceLine: body.sourceLine ?? existing.sourceLine,
      targetLine: body.targetLine ?? existing.targetLine,
    };
    const policy = validateRecommendationForRun(env, runBefore, candidate);
    if (!policy.ok) {
      logWarn("review", "edit rejected by policy", undefined, {
        runId,
        recommendationId,
        errors: policy.errors.length,
      });
      return {
        ok: false,
        status: 400,
        message: policy.errors.map((e) => e.message).join("; "),
        errors: policy.errors,
      };
    }
    next = mergePolicyIntoRecommendation(
      candidate,
      policy,
      RecommendationStatus.edited,
    );
  }

  const updated = store.patchRecommendation(runId, recommendationId, () => next);
  if (!updated) {
    return { ok: false, status: 404, message: "Recommendation or run not found" };
  }

  const run = store.getRun(runId);
  if (!run) {
    return { ok: false, status: 404, message: "Run not found" };
  }
  logInfo("review", `recommendation ${body.action}`, {
    runId,
    recommendationId,
    status: next.status,
    type: next.type,
  });
  return { ok: true, run };
}

export function serializeRunAfterPatch(run: StoredWeeklyRun) {
  return {
    runId: run.runId,
    campaignCode: run.campaignCode,
    asOfDate: run.asOfDate,
    status: run.status,
    pacing: run.pacing,
    recommendations: run.recommendations,
  };
}