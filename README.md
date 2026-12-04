# recommendation-generator

A small multi-campaign stack for **weekly pacing**, **draft budget moves**, and an **account-manager review loop** (approve, edit, reject, then apply). All sample spend and emails live under [`data/seed/`](data/seed/) — it’s fictional.

## Try it (Docker)

You need Docker Desktop or Compose v2. This is the default path (same idea as `ai-agent-gateway`: compose owns the stack).

```bash
git clone <this-repo>
cd recommendation-generator
npm install
npm start    # build, run detached — opens http://localhost:5173
```

| What | URL |
|------|-----|
| UI | http://localhost:5173 |
| API health | http://localhost:3600/health |
| Agent health | http://localhost:3401/health |

Containers show up in Docker Desktop. Compose mounts `./data/seed` read-only and keeps run state in the named `run_store` volume, not in `./data/runs`. To look at run files: `docker compose exec recommendation-service ls /data/runs`.

| Command | What it does |
|---------|----------------|
| `npm start` | Detached compose + wait for health + open UI |
| `npm run dev` | Foreground compose (logs in terminal) |
| `npm run stop` | `docker compose down` |
| `npm run demo:reset` | `down -v` (wipe run volume) + refresh local `data/runs` via seed |

## Try it (local Node, optional)

Only if you prefer processes on the host instead of containers:

```bash
npm install
npm run dev:local    # seed, then gateway :3401, API :3600, web :5173
```

Handy scripts:

| Command | What it does |
|---------|----------------|
| `npm run seed` | Refresh `data/runs/run-catalog.json` (ingestion job index) |
| `npm test` | Tests in every workspace |
| `npm run test:all` | Unit tests + `verify` (golden check for the bundled HPO week) |
| `npm run verify` | Regenerates [`reports/reconciliation_2026-11-22.md`](reports/reconciliation_2026-11-22.md) (verification artifact, not per-run API output) |

## Config

Copy [`.env.example`](.env.example) to `.env` at the repo root (gitignored). Each app also has `config/default.json` and `config/custom-environment-variables.json`.

| Variable | Default | Notes |
|----------|---------|--------|
| `SEED_DIR` | `data/seed` / `/data/seed` in Docker | CSVs, emails, SQLite warehouse |
| `RUN_STORE_DIR` | `data/runs` | `run-catalog.json` + one `{campaignId}_{runId}.json` per run |
| `AGENT_EXTRACT_MODE` | `auto` | Use `replay` for fully offline email extract |
| AWS vars | optional | Only if you want live Bedrock instead of replay |

With the gateway on Bedrock (`AGENT_EXTRACT_MODE=bedrock`), re-capture offline replay JSON from live model output:

```bash
npm run fixtures:refresh -w @recommendation-generator/agent-gateway
```

**Auth (demo only):** The web app sends `X-AM-Email`; the API trusts that header with no SSO or signed token. Campaign scoping still applies, but identity is trivial to spoof. Production would replace this with real SSO/JWT — see [ASSUMPTIONS.md](ASSUMPTIONS.md).

Don’t commit credentials.

## What’s in the repo

```
apps/agent-gateway/          `common/` + `features/emailExtract/` + `prompts/` (+ replay `__fixtures__`)
apps/recommendation-service/ `common/` + `features/*` (HTTP + domain services)
apps/web/                    `common/` + `features/campaigns|runs/` pages & components
packages/contracts/          Shared Zod types
packages/logging/            Shared stdout logging + Hono request middleware
manifests/                   Week manifests (HPO Nov 22 is complete)
data/seed/                   Fictional warehouse + vendor files
```

On boot, the recommendation service seeds the run-store catalog, then serves traffic.

## Read next

| Topic | File |
|-------|------|
| How the pieces fit together | [deliverables/architecture.md](deliverables/architecture.md) |
| If you piloted this for real | [deliverables/rollout.md](deliverables/rollout.md) |
| Locked product/policy choices | [ASSUMPTIONS.md](ASSUMPTIONS.md) |
| Example week output (HPO) | [deliverables/RECOMMENDATIONS.md](deliverables/RECOMMENDATIONS.md) |
| AI disclosure | [CONTRIBUTING-AI.md](CONTRIBUTING-AI.md) |