import { describe, expect, it } from "vitest";
import {
  ApprovalStatus,
  RecommendationStatus,
  ValidationIssueCode,
  WeeklyRunStatus,
} from "@recommendation-generator/contracts";
import path from "node:path";
import { WarehouseSqlite } from "../../reconciliation/warehouse/services/sqlite.js";
import { CampaignRepository } from "../../reconciliation/warehouse/services/campaign-repository.js";
import { reconcileHpoDemoWeek } from "../../../__fixtures__/hpo-week.js";
import { buildRecommendations } from "../../run-engine/recommendations/services/recommendation-builder.js";
import { PACK_EMAIL_INTENTS } from "../../run-engine/validation/fixtures/email-intents-replay.js";
import type { ServiceEnv } from "../../../env.js";
import type { StoredWeeklyRun } from "../../../common/store/run-store.js";
import {
  mergePolicyIntoRecommendation,
  validateRecommendationForRun,
} from "./recommendation-policy.js";

const repoRoot = path.resolve(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "..",
  "..",
  "..",
);

describe("validateRecommendationForRun", () => {
  const warehouse = new WarehouseSqlite(
    path.join(repoRoot, "data", "seed", "campaign_reference.db"),
  );
  const ctx = new CampaignRepository(warehouse).loadContext("HPO-HOL26")!;
  const { pacing } = reconcileHpoDemoWeek();

  const env: ServiceEnv = {
    port: 3600,
    seedDir: path.join(repoRoot, "data", "seed"),
    runStoreDir: "",
    manifestsDir: path.join(repoRoot, "manifests"),
    agentGatewayUrl: "http://127.0.0.1:3401",
    skipSeedOnStartup: true,
    defaultAmEmail: "sam.okafor@miqdigital.com",
  };

  const recs = buildRecommendations({
    ctx,
    pacing,
    asOfRunDate: "2026-11-22",
    emailIntents: PACK_EMAIL_INTENTS,
    includePacingShifts: true,
  });

  const run: StoredWeeklyRun = {
    runId: "test-run",
    campaignId: ctx.campaignId,
    campaignCode: "HPO-HOL26",
    asOfDate: "2026-11-22",
    status: WeeklyRunStatus.in_review,
    pacing,
    recommendations: recs,
    ledger: ctx.lineItems.map((li) => ({
      ioLineCode: li.ioLineCode,
      workingBudget: li.netBudget,
    })),
    emailIntents: PACK_EMAIL_INTENTS,
  };

  const dana = recs.find((r) => r.emailId === "01_2026-11-12");
  const jordan = recs.find((r) => r.emailId === "02_2026-11-18");

  it("allows Dana pack realloc at draft values", () => {
    expect(dana).toBeDefined();
    const policy = validateRecommendationForRun(env, run, dana!);
    expect(policy.ok).toBe(true);
    expect(policy.approval?.status).toBe(ApprovalStatus.satisfied);
  });

  it("keeps Dana's written approval when the extract only names channels", () => {
    const channelOnly = PACK_EMAIL_INTENTS.map((i) =>
      i.emailId === "01_2026-11-12"
        ? { ...i, sourceLine: undefined, targetLine: undefined, channels: ["Audio", "CTV"] }
        : i,
    );
    const policy = validateRecommendationForRun(
      env,
      { ...run, emailIntents: channelOnly },
      dana!,
    );
    expect(policy.approval?.status).toBe(ApprovalStatus.satisfied);
  });

  it("drops Dana's written approval when the edit asks for more than she wrote", () => {
    const edited = {
      ...dana!,
      amount: 25_000,
      status: RecommendationStatus.edited,
    };
    const policy = validateRecommendationForRun(env, run, edited);
    expect(policy.ok).toBe(true);
    expect(policy.approval?.status).not.toBe(ApprovalStatus.satisfied);
  });

  it("rejects illegal edit above source budget", () => {
    expect(dana).toBeDefined();
    const edited = {
      ...dana!,
      amount: 50_000,
      status: RecommendationStatus.edited,
    };
    const policy = validateRecommendationForRun(env, run, edited);
    expect(policy.ok).toBe(false);
    expect(
      policy.errors.some(
        (e) => e.code === ValidationIssueCode.EXCEEDS_LINE_BUDGET,
      ),
    ).toBe(
      true,
    );
  });

  it("rejects Jordan blocked rec for apply", () => {
    expect(jordan).toBeDefined();
    const policy = validateRecommendationForRun(env, run, {
      ...jordan!,
      status: RecommendationStatus.approved,
    });
    expect(policy.ok).toBe(false);
  });

  it("mergePolicyIntoRecommendation refreshes approval on edit", () => {
    expect(dana).toBeDefined();
    const edited = {
      ...dana!,
      amount: 5_000,
      status: RecommendationStatus.edited,
    };
    const policy = validateRecommendationForRun(env, run, edited);
    expect(policy.ok).toBe(true);
    const merged = mergePolicyIntoRecommendation(
      edited,
      policy,
      RecommendationStatus.edited,
    );
    expect(merged.approval.required).toBe("none");
  });

  warehouse.close();
});