import { describe, expect, it } from "vitest";
import type { Recommendation } from "@recommendation-generator/contracts";
import { isRecommendationActionTerminal } from "./recommendationCardState";

function rec(partial: Partial<Recommendation>): Recommendation {
  return {
    id: "id",
    type: "reallocation",
    status: "pending",
    flags: [],
    evidence: [],
    ...partial,
  } as Recommendation;
}

describe("isRecommendationActionTerminal", () => {
  it("treats approved and informational items as terminal", () => {
    expect(isRecommendationActionTerminal(rec({ status: "approved" }))).toBe(
      true,
    );
    expect(
      isRecommendationActionTerminal(
        rec({ type: "informational", status: "blocked" }),
      ),
    ).toBe(true);
  });

  it("allows actions on pending reallocations", () => {
    expect(isRecommendationActionTerminal(rec({ status: "pending" }))).toBe(false);
  });
});