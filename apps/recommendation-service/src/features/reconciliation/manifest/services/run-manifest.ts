import fs from "node:fs";
import path from "node:path";
import type { IngestionJob, RunManifest } from "@recommendation-generator/contracts";
import { IngestionJobSchema } from "@recommendation-generator/contracts";
import { resolveSeedDir, resolveRepoRoot } from "../../../../common/config/paths.js";

export type { RunManifest };

/**
 * Resolves manifest paths relative to repo root or candidate pack.
 */
export function loadManifest(filePath: string): RunManifest {
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as RunManifest;
  const pack = resolveSeedDir();
  const root = resolveRepoRoot();

  const resolveInput = (p?: string): string | undefined => {
    if (!p) return undefined;
    const candidates = [
      path.resolve(root, p),
      path.isAbsolute(p) ? p : path.join(pack, p),
      path.resolve(pack, path.basename(p)),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c.includes("*") ? path.dirname(c) : c)) return c;
    }
    return path.resolve(root, p);
  };

  return {
    ...raw,
    inputs: {
      tradeDeskCsv: resolveInput(raw.inputs.tradeDeskCsv),
      metaCsv: resolveInput(raw.inputs.metaCsv),
      audioCsv: resolveInput(raw.inputs.audioCsv),
      emailGlob: resolveInput(raw.inputs.emailGlob) ?? raw.inputs.emailGlob,
    },
    warehouseDb: raw.warehouseDb
      ? resolveInput(raw.warehouseDb)
      : path.join(pack, "campaign_reference.db"),
  };
}

export function manifestToIngestionJob(
  manifest: RunManifest,
  id: string,
): IngestionJob {
  const missing: string[] = [];
  for (const [key, val] of Object.entries(manifest.inputs)) {
    if (!val) missing.push(key);
    else if (key !== "emailGlob" && !fs.existsSync(val)) missing.push(key);
  }

  const job: IngestionJob = {
    id,
    campaignCode: manifest.campaignCode,
    asOfDate: manifest.asOfDate,
    inputs: manifest.inputs,
    warehouseDb: manifest.warehouseDb ?? "",
    status: missing.length ? "missing_inputs" : "ready",
    missing: missing.length ? missing : undefined,
  };

  return IngestionJobSchema.parse(job);
}