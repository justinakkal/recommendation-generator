/**
 * Re-capture replay JSON from live Bedrock using the same extract payload shape
 * as recommendation-service (date-only sentAt, messageId = email filename stem).
 *
 * Prerequisites: agent-gateway running with Bedrock configured, or run via:
 *   AGENT_EXTRACT_MODE=bedrock npm run dev -w @recommendation-generator/agent-gateway
 *
 * Usage (from repo root):
 *   node apps/agent-gateway/scripts/refresh-replay-fixtures.mjs
 *   AGENT_GATEWAY_URL=http://localhost:3401 node apps/agent-gateway/scripts/refresh-replay-fixtures.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);
const emailDir = path.join(repoRoot, "data/seed/emails");
const fixturesDir = path.join(
  repoRoot,
  "apps/agent-gateway/src/__fixtures__/replay/hpo-hol26-emails",
);
const baseUrl = process.env.AGENT_GATEWAY_URL ?? "http://localhost:3401";

function normalizeSubject(s) {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeSentAt(s) {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s.trim() : d.toISOString();
}

function subjectSentAtHash(subject, sentAt) {
  const payload = `${normalizeSubject(subject)}|${normalizeSentAt(sentAt)}`;
  return createHash("sha256").update(payload).digest("hex").slice(0, 16);
}

const HEADER = /^(From|To|Cc|Date|Subject):\s*(.+)$/i;

for (const file of fs
  .readdirSync(emailDir)
  .filter((f) => f.endsWith(".txt"))
  .sort()) {
  const raw = fs.readFileSync(path.join(emailDir, file), "utf8");
  const lines = raw.split(/\r?\n/);
  const headers = {};
  let i = 0;
  for (; i < lines.length; i++) {
    const m = lines[i].match(HEADER);
    if (!m) break;
    headers[m[1].toLowerCase()] = m[2].trim();
  }
  const bodyText = lines.slice(i + 1).join("\n").trim();
  const id = path.basename(file, ".txt");
  const seq = id.split("_")[0];
  const d = new Date(headers.date);
  const sentAt = Number.isNaN(d.getTime())
    ? headers.date?.slice(0, 10)
    : d.toISOString().slice(0, 10);
  const subject = headers.subject ?? "";
  const payload = {
    messageId: id,
    from: headers.from,
    to: headers.to,
    subject,
    sentAt,
    bodyText,
  };

  const res = await fetch(`${baseUrl}/extract/email`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    console.error(id, res.status, await res.text());
    process.exit(1);
  }
  const out = await res.json();
  if (out.meta?.mode !== "bedrock") {
    console.error(
      `${id}: expected bedrock extract (got ${out.meta?.mode ?? "unknown"}); set AGENT_EXTRACT_MODE=bedrock on the gateway`,
    );
    process.exit(1);
  }

  const fixture = {
    match: {
      messageIds: [id, `hpo-hol26-email-${seq}`],
      subject,
      sentAt,
      subjectSentAtHash: subjectSentAtHash(subject, sentAt),
    },
    candidate: out.candidate,
    availabilityStatements: out.availabilityStatements ?? [],
  };

  const outPath = path.join(fixturesDir, `${id}.json`);
  fs.writeFileSync(outPath, `${JSON.stringify(fixture, null, 2)}\n`);
  console.log("wrote", path.relative(repoRoot, outPath));
}