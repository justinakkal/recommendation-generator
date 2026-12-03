import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchCampaigns, getApiBase } from "./client";

describe("getApiBase", () => {
  it("returns a non-empty base in test env", () => {
    expect(getApiBase().length).toBeGreaterThan(0);
  });
});

describe("fetchCampaigns", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps ingestionJob fields when top-level status is missing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        text: async () =>
          JSON.stringify({
            campaigns: [
              {
                campaignId: 1,
                campaignCode: "HPO-HOL26",
                campaignName: "Holiday",
                ioNumber: "IO-1",
                ingestionJob: { status: "ready", asOfDate: "2026-11-22" },
              },
            ],
          }),
      }),
    );

    const { campaigns } = await fetchCampaigns();
    expect(campaigns[0]?.ingestionStatus).toBe("ready");
    expect(campaigns[0]?.weekEnding).toBe("2026-11-22");
  });
});