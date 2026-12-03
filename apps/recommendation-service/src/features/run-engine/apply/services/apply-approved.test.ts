import { describe, expect, it } from "vitest";
import type { Recommendation } from "@recommendation-generator/contracts";
import {
  applyRecommendationsToLedger,
  ledgerFromLineItems,
} from "./apply-approved.js";

describe("applyRecommendationsToLedger", () => {
  it("updates ledger without changing IO total", () => {
    const initial = ledgerFromLineItems([
      { ioLineCode: "L06", netBudget: 40_000 },
      { ioLineCode: "L01", netBudget: 180_000 },
    ]);
    const rec: Recommendation = {
      id: "rec-1",
      type: "reallocation",
      sourceLine: "L06",
      targetLine: "L01",
      amount: 20_000,
      status: "approved",
      flags: [],
      evidence: [{ source: "01", detail: "test" }],
      approval: {
        required: "reallocation",
        status: "satisfied",
        suggestedApprovers: [],
      },
    };
    const result = applyRecommendationsToLedger(
      {
        runId: "run-1",
        campaignId: 3001,
        recommendations: [rec],
        appliedBy: "sam.okafor@miqdigital.com",
      },
      initial,
    );
    expect(result.ok).toBe(true);
    const l06 = result.ledger.find((l) => l.ioLineCode === "L06")!;
    const l01 = result.ledger.find((l) => l.ioLineCode === "L01")!;
    expect(l06.workingBudget).toBe(20_000);
    expect(l01.workingBudget).toBe(200_000);
    const totalBefore = 220_000;
    const totalAfter = result.ledger.reduce((s, l) => s + l.workingBudget, 0);
    expect(totalAfter).toBe(totalBefore);
    expect(result.auditEvents).toHaveLength(1);
  });

  it("returns initial ledger when a row fails validation", () => {
    const initial = ledgerFromLineItems([
      { ioLineCode: "L06", netBudget: 40_000 },
      { ioLineCode: "L01", netBudget: 180_000 },
    ]);
    const okRec: Recommendation = {
      id: "rec-ok",
      type: "reallocation",
      sourceLine: "L06",
      targetLine: "L01",
      amount: 10_000,
      status: "approved",
      flags: [],
      evidence: [],
      approval: { required: "none", status: "not_needed", suggestedApprovers: [] },
    };
    const badRec: Recommendation = {
      id: "rec-bad",
      type: "reallocation",
      sourceLine: "L06",
      targetLine: "L01",
      amount: 50_000,
      status: "approved",
      flags: [],
      evidence: [],
      approval: { required: "none", status: "not_needed", suggestedApprovers: [] },
    };
    const result = applyRecommendationsToLedger(
      {
        runId: "run-1",
        campaignId: 3001,
        recommendations: [okRec, badRec],
        appliedBy: "sam.okafor@miqdigital.com",
      },
      initial,
    );
    expect(result.ok).toBe(false);
    expect(result.ledger).toEqual(initial);
    expect(result.auditEvents).toHaveLength(0);
  });
});