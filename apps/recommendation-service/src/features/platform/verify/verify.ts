import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import {
  DataQualityFlagCode,
  DeliveryPlatform,
  PACING_PROJECTION_FLAG_CODES,
} from "@recommendation-generator/contracts";
import { logError, logInfo } from "@recommendation-generator/logging";
import { loadManifest } from "../../reconciliation/manifest/services/run-manifest.js";
import {
  executeManifestReconcile,
  type ReconcileResult,
} from "../../reconciliation/reconcile/services/weekly-reconcile.js";
import { resolveReportPath, resolveRepoRoot } from "../../../common/config/paths.js";
import type { RunManifest } from "@recommendation-generator/contracts";
import { parseMoney } from "../../reconciliation/ingest/functions/money.js";

/** Hand-summed from the source CSVs while building; re-derived below on every run. */
const GOLDEN: Record<string, { spend: number; expected: number }> = {
  L01: { spend: 52_000, expected: 67_500 },
  L02: { spend: 34_200, expected: 33_750 },
  L03: { spend: 33_900, expected: 26_250 },
  L04: { spend: 19_100, expected: 15_000 },
  L05: { spend: 16_800, expected: 21_428.57 },
  L06: { spend: 10_025.57, expected: 15_000 },
};

const AUDIO_GROSS_FACTOR = 1.15;
const PROJECTION_CODES = PACING_PROJECTION_FLAG_CODES;

type Manifest = RunManifest;

interface PlatformCheck {
  platform: string;
  file: string;
  rawTotal: number;
  rawNote: string;
  mapped: number;
  excluded: Array<{ reason: string; amount: number }>;
}

interface EntityRow {
  platform: string;
  entity: string;
  spend: number;
  destination: string;
}

function main(): void {
  const manifestPath =
    process.env.VERIFY_MANIFEST ??
    path.join(
      resolveRepoRoot(),
      "manifests",
      "hpo-hol26-2026-11-22.json",
    );
  const manifest = loadManifest(manifestPath);
  const result = executeManifestReconcile(manifest);
  const { pacing } = result;
  const failures: string[] = [];

  for (const [line, golden] of Object.entries(GOLDEN)) {
    const row = pacing.find((p) => p.ioLineCode === line);
    if (!row) {
      failures.push(`Missing pacing row ${line}`);
      continue;
    }
    if (Math.abs(row.spendToDate - golden.spend) > 0.02) {
      failures.push(`${line} spend ${row.spendToDate} !== golden ${golden.spend}`);
    }
    if (Math.abs(row.expectedSpend - golden.expected) > 0.5) {
      failures.push(`${line} expected ${row.expectedSpend} !== golden ${golden.expected}`);
    }
  }

  const checks = platformChecks(manifest, result);
  for (const c of checks) {
    const excluded = c.excluded.reduce((s, e) => s + e.amount, 0);
    const diff = c.rawTotal - c.mapped - excluded;
    if (Math.abs(diff) > 0.05) {
      failures.push(
        `${c.platform}: raw ${money(c.rawTotal)} != mapped ${money(c.mapped)} + excluded ${money(excluded)} (off by ${money(diff)})`,
      );
    }
  }

  const reportPath = resolveReportPath("reconciliation_2026-11-22.md");
  const repoRoot = path.dirname(path.dirname(reportPath));
  const md = renderReport(manifest, result, checks, failures, repoRoot);
  fs.writeFileSync(reportPath, md, "utf8");

  logInfo("verify", `Wrote ${reportPath}`);
  if (failures.length) {
    for (const f of failures) logError("verify", "check failed", f);
    process.exit(1);
  }
  logInfo("verify", "Verification passed.");
}

/**
 * Re-sums each raw file directly (no ingestor filtering) and checks every
 * dollar either lands on an IO line or sits in a named exclusion.
 */
function platformChecks(manifest: Manifest, result: ReconcileResult): PlatformCheck[] {
  const { mapping, ingestFlags, facts } = result;
  const asOf = manifest.asOfDate;
  const mappedByPlatform = new Map<string, number>();
  for (const entries of mapping.byLine.values()) {
    for (const e of entries) {
      mappedByPlatform.set(e.platform, (mappedByPlatform.get(e.platform) ?? 0) + e.spend);
    }
  }
  const factPlatform = new Map(facts.map((f) => [f.entityName, f.platform]));
  const excludedFor = (platform: string) =>
    mapping.flags
      .filter(
        (f) =>
          (f.code === DataQualityFlagCode.UNMAPPED_SPEND ||
            f.code === DataQualityFlagCode.OTHER_IO_MAPPED) &&
          f.entityName &&
          factPlatform.get(f.entityName) === platform,
      )
      .map((f) => ({ reason: `${f.code}: ${f.entityName}`, amount: f.amount ?? 0 }));

  const checks: PlatformCheck[] = [];

  if (manifest.inputs.tradeDeskCsv) {
    const rows = readCsv(manifest.inputs.tradeDeskCsv);
    const inRange = rows.filter((r) => r.Date && r.Date <= asOf);
    checks.push({
      platform: DeliveryPlatform.trade_desk,
      file: manifest.inputs.tradeDeskCsv,
      rawTotal: sum(inRange.map((r) => parseMoney(r["Spend (USD)"]))),
      rawNote: `${inRange.length} daily rows dated on or before ${asOf}, "Spend (USD)" column`,
      mapped: mappedByPlatform.get("trade_desk") ?? 0,
      excluded: excludedFor("trade_desk"),
    });
  }

  if (manifest.inputs.metaCsv) {
    const rows = readCsv(manifest.inputs.metaCsv);
    const inRange = rows.filter((r) => r["Reporting ends"] <= asOf);
    checks.push({
      platform: "meta",
      file: manifest.inputs.metaCsv,
      rawTotal: sum(inRange.map((r) => Number(r["Amount spent (USD)"]))),
      rawNote: `${inRange.length} weekly ad set rows, "Amount spent (USD)" column`,
      mapped: mappedByPlatform.get("meta") ?? 0,
      excluded: [
        ...ingestFlags
          .filter((f) => f.code === DataQualityFlagCode.META_ALWAYS_ON_EXCLUDED)
          .map((f) => ({ reason: `${f.code}: ${f.entityName}`, amount: f.amount ?? 0 })),
        ...excludedFor("meta"),
      ],
    });
  }

  if (manifest.inputs.audioCsv) {
    const content = fs.readFileSync(manifest.inputs.audioCsv, "utf8");
    const body = content.slice(content.indexOf("Week Ending"));
    const rows = parse(body, {
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true,
    }) as Array<Record<string, string>>;
    const grossCol = Object.keys(rows[0] ?? {}).find((k) => k.startsWith("Gross Cost"));
    const totalsRow = rows.find((r) => r["Week Ending"] === "Totals");
    const vendorGross = totalsRow && grossCol ? parseMoney(totalsRow[grossCol]) : 0;
    const stationRows = rows.filter((r) => r["Week Ending"] !== "Totals" && r["Station Group"]);
    const rowGross = grossCol ? sum(stationRows.map((r) => parseMoney(r[grossCol]))) : 0;
    checks.push({
      platform: "audio",
      file: manifest.inputs.audioCsv,
      rawTotal: round2(vendorGross / AUDIO_GROSS_FACTOR),
      rawNote: `vendor Totals row ${money(vendorGross)} gross (station rows sum to ${money(rowGross)}) / ${AUDIO_GROSS_FACTOR} = net`,
      mapped: mappedByPlatform.get("audio") ?? 0,
      excluded: excludedFor("audio"),
    });
  }

  return checks;
}

function entityRows(result: ReconcileResult): EntityRow[] {
  const { mapping, facts } = result;
  const lineByEntity = new Map<string, string>();
  for (const [line, entries] of mapping.byLine) {
    for (const e of entries) {
      lineByEntity.set(e.entityName, e.provisional ? `${line} (provisional)` : line);
    }
  }
  const excludedByEntity = new Map(
    mapping.flags
      .filter(
        (f) =>
          f.entityName && f.code !== DataQualityFlagCode.PROVISIONAL_FUZZY_MAP,
      )
      .map((f) => [f.entityName!, `excluded (${f.code})`]),
  );
  return facts
    .map((f) => ({
      platform: f.platform,
      entity: f.entityName,
      spend: f.spend,
      destination:
        lineByEntity.get(f.entityName) ?? excludedByEntity.get(f.entityName) ?? "?",
    }))
    .sort((a, b) => a.platform.localeCompare(b.platform) || a.entity.localeCompare(b.entity));
}

function renderReport(
  manifest: Manifest,
  result: ReconcileResult,
  checks: PlatformCheck[],
  failures: string[],
  repoRoot: string,
): string {
  const { pacing, mapping, ingestFlags } = result;
  const rel = (p?: string) => (p ? path.relative(repoRoot, p) : "");
  const lines: string[] = [
    `# Pacing & source tie-out (golden check) — ${manifest.campaignCode}`,
    ``,
    `**Not** produced by \`POST …/runs\`. This file is overwritten by \`npm run verify\` as an integration check on the **bundled demo manifest** (\`manifests/hpo-hol26-2026-11-22.json\`). Weekly runs are stored as \`{campaignId}_{runId}.json\` in the run store; they do not emit a separate reconciliation markdown file.`,
    ``,
    `The check fails if any line drifts from hand-summed totals, or if any source dollar can't be accounted for.`,
    ``,
    `As-of date (manifest): **${manifest.asOfDate}**`,
    ``,
    `## Pacing summary`,
    ``,
    `| Line | Channel | Budget | Spend | Expected | Variance | Status | Data as-of |`,
    `|------|---------|--------|-------|----------|----------|--------|------------|`,
  ];
  for (const row of pacing) {
    lines.push(
      `| ${row.ioLineCode} | ${row.channel} | ${money(row.netBudget)} | ${money(row.spendToDate)} | ${money(row.expectedSpend)} | ${(row.variancePct * 100).toFixed(1)}% | ${row.status} | ${row.spendAsOfDate} |`,
    );
  }

  lines.push(``, `## Pacing flags`, ``);
  const projection = pacing.flatMap((p) =>
    p.flags.filter((f) => PROJECTION_CODES.has(f.code)).map((f) => ({ line: p.ioLineCode, ...f })),
  );
  if (!projection.length) lines.push(`None.`);
  for (const f of projection) lines.push(`- **${f.line} ${f.code}**: ${f.message}`);

  lines.push(``, `## Data quality flags`, ``);
  const seen = new Set<string>();
  for (const f of [...mapping.flags, ...ingestFlags]) {
    const key = `${f.code}|${f.message}|${f.amount ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(`- **${f.code}**: ${f.message}${f.amount ? ` (${money(f.amount)})` : ""}`);
  }

  lines.push(
    ``,
    `## Source tie-out`,
    ``,
    `Each raw file is re-summed directly and has to equal what was mapped to IO lines plus what was explicitly excluded.`,
    ``,
    `| Platform | Raw total (net) | Mapped to lines | Excluded | Difference | How the raw total was taken |`,
    `|----------|-----------------|-----------------|----------|------------|------------------------------|`,
  );
  for (const c of checks) {
    const excluded = c.excluded.reduce((s, e) => s + e.amount, 0);
    lines.push(
      `| ${c.platform} | ${money(c.rawTotal)} | ${money(c.mapped)} | ${money(excluded)} | ${money(c.rawTotal - c.mapped - excluded)} | ${c.rawNote} |`,
    );
  }

  lines.push(
    ``,
    `### Every platform entity`,
    ``,
    `| Platform | Entity | Net spend | Goes to |`,
    `|----------|--------|-----------|---------|`,
  );
  for (const r of entityRows(result)) {
    lines.push(`| ${r.platform} | ${r.entity} | ${money(r.spend)} | ${r.destination} |`);
  }
  for (const f of ingestFlags.filter(
    (f) => f.code === DataQualityFlagCode.META_ALWAYS_ON_EXCLUDED,
  )) {
    lines.push(`| meta | ${f.entityName} | ${money(f.amount ?? 0)} | excluded (${f.code}) |`);
  }

  lines.push(``, `## Golden check`, ``);
  if (failures.length) {
    lines.push(`**FAILED**`, ``);
    for (const f of failures) lines.push(`- ${f}`);
  } else {
    lines.push(`All line totals match the hand-summed values, and every source dollar is accounted for.`);
  }

  lines.push(
    ``,
    `Inputs:`,
    `- TTD: \`${rel(manifest.inputs.tradeDeskCsv)}\``,
    `- Meta: \`${rel(manifest.inputs.metaCsv)}\``,
    `- Audio: \`${rel(manifest.inputs.audioCsv)}\``,
    `- DB: \`${rel(manifest.warehouseDb)}\``,
    ``,
  );

  return lines.join("\n");
}

function readCsv(file: string): Array<Record<string, string>> {
  return parse(fs.readFileSync(file, "utf8"), {
    columns: true,
    skip_empty_lines: true,
    relax_column_count: true,
  }) as Array<Record<string, string>>;
}

function sum(values: number[]): number {
  return round2(values.reduce((s, v) => s + v, 0));
}

function money(n: number): string {
  const r = round2(n);
  const sign = r < 0 ? "-" : "";
  return `${sign}$${Math.abs(r).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

main();
