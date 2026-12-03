import { describe, expect, it } from "vitest";
import path from "node:path";
import type { ServiceEnv } from "../../../env.js";
import { resolveCampaignAccess } from "./am-access.js";

const repoRoot = path.resolve(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "..",
  "..",
  "..",
);

const env: ServiceEnv = {
  port: 3600,
  seedDir: path.join(repoRoot, "data", "seed"),
  runStoreDir: "",
  manifestsDir: path.join(repoRoot, "manifests"),
  agentGatewayUrl: "http://127.0.0.1:3401",
  skipSeedOnStartup: true,
  defaultAmEmail: "sam.okafor@miqdigital.com",
};

describe("resolveCampaignAccess", () => {
  it("allows Sam on HPO-HOL26", () => {
    const result = resolveCampaignAccess(
      env,
      "sam.okafor@miqdigital.com",
      "HPO-HOL26",
    );
    expect(result).toEqual({ allowed: true, campaignId: expect.any(Number) });
  });

  it("forbids Hannah (FHG team) from HPO-HOL26", () => {
    const result = resolveCampaignAccess(
      env,
      "hannah.pruett@miqdigital.com",
      "HPO-HOL26",
    );
    expect(result).toEqual({ allowed: false, reason: "forbidden" });
  });

  it("returns not_found for unknown code", () => {
    const result = resolveCampaignAccess(env, "sam.okafor@miqdigital.com", "NOPE");
    expect(result).toEqual({ allowed: false, reason: "not_found" });
  });
});