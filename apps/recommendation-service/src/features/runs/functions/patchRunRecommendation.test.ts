import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ApprovalStatus,
  RecommendationStatus,
  RecommendationType,
  RequiredApprovalLevel,
  WeeklyRunStatus,
} from "@recommendation-generator/contracts";
import { getServiceRunStore } from "../../../common/store/run-store.js";
import type { ServiceEnv } from "../../../env.js";
import { WarehouseSqlite } from "../../reconciliation/warehouse/services/sqlite.js";
import { CampaignRepository } from "../../reconciliation/warehouse/services/campaign-repository.js";
import { patchRunRecommendation } from "./patchRunRecommendation.js";

const repoRoot = path.resolve(import.meta.dirname, "..", "..", "..", "..", "..", "..");
const seedDir = path.join(repoRoot, "data", "seed");

describe("patchRunRecommendation", () => {
  it("refuses to approve a blocked recommendation", () => {
    const warehouse = new WarehouseSqlite(path.join(seedDir, "campaign_reference.db"));
    const ctx = new CampaignRepository(warehouse).loadContext("HPO-HOL26")!;
    warehouse.close();

    const runStoreDir = fs.mkdtempSync(path.join(os.tmpdir(), "rg-patch-"));
    const env: ServiceEnv = {
      port: 3600,
      seedDir,
      runStoreDir,
      manifestsDir: path.join(repoRoot, "manifests"),
      agentGatewayUrl: "http://127.0.0.1:3401",
      skipSeedOnStartup: true,
      defaultAmEmail: "sam.okafor@miqdigital.com",
    };
    getServiceRunStore(runStoreDir).saveRun({
      runId: "r1",
      campaignId: ctx.summary.campaignId,
      campaignCode: "HPO-HOL26",
      asOfDate: "2026-11-22",
      status: WeeklyRunStatus.in_review,
      pacing: [],
      ledger: [],
      recommendations: [
        {
          id: "jordan",
          type: RecommendationType.blocked,
          sourceLine: "L03",
          targetLine: "L04",
          amount: 15_000,
          status: RecommendationStatus.blocked,
          flags: [],
          evidence: [],
          approval: {
            required: RequiredApprovalLevel.reallocation,
            status: ApprovalStatus.blocked,
            suggestedApprovers: [],
          },
        },
      ],
    });

    const result = patchRunRecommendation(env, "sam.okafor@miqdigital.com", "r1", "jordan", {
      action: "approve",
    });
    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(getServiceRunStore(runStoreDir).getRun("r1")!.recommendations[0]!.status).toBe(
      RecommendationStatus.blocked,
    );
  });
});