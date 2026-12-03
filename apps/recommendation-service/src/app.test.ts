import { describe, expect, it, beforeAll } from "vitest";
import { ValidationIssueCode } from "@recommendation-generator/contracts";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "./app.js";
import type { ServiceEnv } from "./env.js";
import { runStartupSeed } from "./features/campaigns/services/seed-sync.js";

describe("recommendation-service routes", () => {
  let app: ReturnType<typeof createApp>;
  let env: ServiceEnv;

  beforeAll(async () => {
    const repoRoot = path.resolve(import.meta.dirname, "..", "..", "..");
    const tmpRunStore = fs.mkdtempSync(path.join(os.tmpdir(), "rg-runs-"));
    env = {
      port: 3600,
      seedDir: path.join(repoRoot, "data", "seed"),
      runStoreDir: tmpRunStore,
      manifestsDir: path.join(repoRoot, "manifests"),
      agentGatewayUrl: "http://127.0.0.1:3401",
      skipSeedOnStartup: false,
      defaultAmEmail: "sam.okafor@miqdigital.com",
    };
    await runStartupSeed(env);
    app = createApp(env);
  });

  it("GET /health returns ok", async () => {
    const res = await app.request("http://localhost/health");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("ok");
  });

  it("GET /campaigns filters by Sam account_team", async () => {
    const res = await app.request("http://localhost/campaigns", {
      headers: { "X-AM-Email": "sam.okafor@miqdigital.com" },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      campaigns: Array<{ campaignCode: string }>;
    };
    expect(body.campaigns.some((c) => c.campaignCode === "HPO-HOL26")).toBe(true);
  });

  it("rejects over-budget edits and won't apply an over-15% shift without written approval", async () => {
    const createRes = await app.request(
      "http://localhost/campaigns/HPO-HOL26/runs",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-AM-Email": "sam.okafor@miqdigital.com",
        },
        body: JSON.stringify({ asOfDate: "2026-11-22" }),
      },
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { run: { runId: string } };
    const runRes = await app.request(
      `http://localhost/runs/${created.run.runId}`,
      {
        headers: { "X-AM-Email": "sam.okafor@miqdigital.com" },
      },
    );
    expect(runRes.status).toBe(200);
    const runBody = (await runRes.json()) as {
      recommendations: Array<{ id: string; type: string; sourceLine?: string }>;
    };
    const shift = runBody.recommendations.find((r) => r.type === "pacing_shift");
    expect(shift).toBeDefined();

    const edit = (amount: number) =>
      app.request(
        `http://localhost/runs/${created.run.runId}/recommendations/${shift!.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "edit", amount }),
        },
      );

    expect((await edit(1_000_000)).status).toBe(400);
    expect((await edit(50_000)).status).toBe(200);

    const applyRes = await app.request(
      `http://localhost/runs/${created.run.runId}/apply`,
      { method: "POST" },
    );
    expect(applyRes.status).toBe(400);
    const applyBody = (await applyRes.json()) as { errors: Array<{ code: string }> };
    expect(
      applyBody.errors.some(
        (e) => e.code === ValidationIssueCode.APPROVAL_NOT_ON_FILE,
      ),
    ).toBe(true);
  });

  it("returns 403 when another AM reads or creates HPO runs", async () => {
    const samCreate = await app.request(
      "http://localhost/campaigns/HPO-HOL26/runs",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-AM-Email": "sam.okafor@miqdigital.com",
        },
        body: JSON.stringify({ asOfDate: "2026-11-22" }),
      },
    );
    expect(samCreate.status).toBe(201);
    const { run } = (await samCreate.json()) as { run: { runId: string } };
    const runId = run.runId;

    const hannahCreate = await app.request(
      "http://localhost/campaigns/HPO-HOL26/runs",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-AM-Email": "hannah.pruett@miqdigital.com",
        },
        body: JSON.stringify({ asOfDate: "2026-11-22" }),
      },
    );
    expect(hannahCreate.status).toBe(403);

    const hannahGet = await app.request(`http://localhost/runs/${runId}`, {
      headers: { "X-AM-Email": "hannah.pruett@miqdigital.com" },
    });
    expect(hannahGet.status).toBe(403);
  });
});