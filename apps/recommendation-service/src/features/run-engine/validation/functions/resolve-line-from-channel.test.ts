import { describe, expect, it } from "vitest";
import path from "node:path";
import { WarehouseSqlite } from "../../../reconciliation/warehouse/services/sqlite.js";
import { CampaignRepository } from "../../../reconciliation/warehouse/services/campaign-repository.js";
import { resolveLineFromChannels } from "./resolve-line-from-channel.js";

const repoRoot = path.resolve(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "..",
  "..",
  "..",
  "..",
);
const ctx = new CampaignRepository(
  new WarehouseSqlite(
    path.join(repoRoot, "data", "seed", "campaign_reference.db"),
  ),
).loadContext("HPO-HOL26")!;

describe("resolveLineFromChannels", () => {
  it("uses explicit io line codes from the warehouse", () => {
    expect(resolveLineFromChannels("L06", [], ctx, "source")).toBe("L06");
  });

  it("maps pack email channel labels via line channel/placement metadata", () => {
    expect(
      resolveLineFromChannels(undefined, ["Audio", "CTV"], ctx, "source"),
    ).toBe("L06");
    expect(
      resolveLineFromChannels(undefined, ["Audio", "CTV"], ctx, "target"),
    ).toBe("L01");
    expect(
      resolveLineFromChannels(
        undefined,
        ["display prospecting", "retargeting"],
        ctx,
        "source",
      ),
    ).toBe("L03");
    expect(
      resolveLineFromChannels(
        undefined,
        ["display prospecting", "retargeting"],
        ctx,
        "target",
      ),
    ).toBe("L04");
  });
});