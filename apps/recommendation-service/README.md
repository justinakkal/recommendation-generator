# recommendation-service

HTTP API for weekly runs: reconcile pacing, validate intents, AM review mutations, apply to a ledger. See [`src/features/README.md`](src/features/README.md) for the map (7 top-level folders, not 17). HTTP slices use **`*Controller.ts`** + **`functions/`**; **`reconciliation/`** is data-in; **`run-engine/`** is policy + recs + apply. Email understanding is delegated to **agent-gateway**.

## Quick mental model

1. `POST /campaigns/:code/runs` — build a run (reconcile + extract emails + recommendations)
2. `GET /runs/:id` — pacing + cards
3. `PATCH .../recommendations/:id` — approve / reject / edit (edit re-runs policy)
4. `POST /runs/:id/apply` — commit approved rows to the ledger (refused unless approval is `not_needed` or written approval is on file)

Campaign access uses the same `account_team` check as `GET /campaigns` (`X-AM-Email`).

## Routes

| Method | Path | Notes |
|--------|------|--------|
| GET | `/health` | Up + seed stats |
| GET | `/campaigns` | `CampaignListItem[]`: flat `ingestionStatus` + optional `weekEnding` (not nested `ingestionJob`) |
| POST | `/campaigns/:code/runs` | Body: `{ "asOfDate": "YYYY-MM-DD" }` |
| GET | `/runs/:runId` | Full run payload; run `status` is `draft` \| `in_review` \| `applied` |
| PATCH | `/runs/:runId/recommendations/:id` | `{ "action": "approve" \| "reject" }` or `{ "action": "edit", "amount"?, "sourceLine"?, "targetLine"? }` |
| POST | `/validate/email-intent` | Stateless policy on a candidate |
| POST | `/validate/reallocation` | Optional `runId` for that week’s pacing |
| POST | `/runs/:runId/apply` | Ledger + audit; 400 `APPROVAL_NOT_ON_FILE` if a move still needs client approval |

403 when the AM isn’t on the campaign team.

## Env (see also repo root `.env.example`)

| Variable | Default | |
|----------|---------|---|
| `PORT` | 3600 | |
| `SEED_DIR` | `data/seed` | Warehouse + CSV/email |
| `RUN_STORE_DIR` | `data/runs` | `run-catalog.json` + per-run JSON files |
| `MANIFESTS_DIR` | `manifests` | |
| `AGENT_GATEWAY_URL` | `http://127.0.0.1:3401` | |
| `SKIP_SEED_ON_STARTUP` | false | |
| `DEFAULT_AM_EMAIL` | Sam’s demo email | If header missing |

## Internals (short)

- Startup: `runStartupSeed()` → `run-catalog.json`
- Create run: reconcile manifest → gateway per email → `buildRecommendations` → save
- Apply: deterministic ledger math only; no DSP

CORS is on for the Vite dev server.

## Run this app alone

```bash
cd recommendation-generator
npm install
npm run build -w @recommendation-generator/recommendation-service
npm run dev -w @recommendation-generator/recommendation-service
```