import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { WeeklyRunStatus } from "@recommendation-generator/contracts";
import { getServiceRunStore, runFileName } from "./run-store.js";

describe("ServiceRunStore", () => {
  it("persists each run as campaignId_runId.json", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rg-store-"));
    const store = getServiceRunStore(dir);
    const run = {
      runId: "abc-123",
      campaignId: 42,
      campaignCode: "HPO-HOL26",
      asOfDate: "2026-11-22",
      status: WeeklyRunStatus.in_review,
      pacing: [],
      recommendations: [],
      ledger: [],
    };
    store.saveRun(run);
    const expected = path.join(dir, runFileName(42, "abc-123"));
    expect(fs.existsSync(expected)).toBe(true);
    expect(store.getRun("abc-123")).toEqual(run);
    expect(fs.existsSync(path.join(dir, "service-runs.json"))).toBe(false);
  });
});