import { describe, expect, it } from "vitest";
import {
  DataQualityFlagCode,
  type DataQualityFlagCode as DataQualityFlagCodeType,
} from "@recommendation-generator/contracts";
import { reconcileHpoDemoWeek } from "../../../../__fixtures__/hpo-week.js";

const GOLDEN: Record<string, { spend: number; expected: number; status: string }> = {
  L01: { spend: 52_000, expected: 67_500, status: "behind" },
  L02: { spend: 34_200, expected: 33_750, status: "on_track" },
  L03: { spend: 33_900, expected: 26_250, status: "ahead" },
  L04: { spend: 19_100, expected: 15_000, status: "ahead" },
  L05: { spend: 16_800, expected: 21_428.57, status: "behind" },
  L06: { spend: 10_025.57, expected: 15_000, status: "behind" },
};

describe("HPO Nov 22 pacing golden totals", () => {
  it("matches plan reconciliation numbers per line", () => {
    const { pacing, mapping, ingestFlags } = reconcileHpoDemoWeek();

    for (const [line, g] of Object.entries(GOLDEN)) {
      const row = pacing.find((p) => p.ioLineCode === line);
      expect(row, line).toBeDefined();
      expect(row!.spendToDate).toBeCloseTo(g.spend, 1);
      expect(row!.expectedSpend).toBeCloseTo(g.expected, 0);
      expect(row!.status).toBe(g.status);
    }

    expect(mapping.unmappedSpend).toBeCloseTo(412.18, 2);
    const olvFlag = pacing
      .find((p) => p.ioLineCode === "L02")
      ?.flags.some(
        (f) => f.code === DataQualityFlagCode.PROVISIONAL_FUZZY_MAP,
      );
    expect(olvFlag).toBe(true);

    const metaFlag = ingestFlags.some(
      (f) => f.code === DataQualityFlagCode.META_ALWAYS_ON_EXCLUDED,
    );
    expect(metaFlag).toBe(true);
  });

  it("projects early budget exhaustion and underspend from run rate", () => {
    const { pacing } = reconcileHpoDemoWeek();
    const flag = (line: string, code: DataQualityFlagCodeType) =>
      pacing.find((p) => p.ioLineCode === line)?.flags.find((f) => f.code === code);

    expect(
      flag("L04", DataQualityFlagCode.BUDGET_EXHAUSTS_EARLY)?.message,
    ).toContain("2026-12-15");
    expect(flag("L04", DataQualityFlagCode.RETARGETING_CAP_HEADROOM)?.amount).toBe(
      8_000,
    );
    expect(
      flag("L01", DataQualityFlagCode.PROJECTED_UNDERSPEND)?.amount,
    ).toBeCloseTo(41_333.33, 0);
    expect(flag("L02", DataQualityFlagCode.PROJECTED_UNDERSPEND)).toBeUndefined();
  });
});