# Architecture

**In one line:** vendor files and warehouse tables go in, deterministic code does all the money math and IO policy, an LLM only reads emails, and a person approves before anything moves.

## How data flows

```
TTD / Meta / Soundwave files ─┐
campaign_reference.db ────────┼─> reconcile ─> pace ─> policy ─> draft recommendations ─> AM review ─> apply ─> ledger + audit
client emails ─> LLM extract ─┘                         ^
                  (structured intent only)              └─ every intent is re-validated here
```

- **Reconcile:** convert audio gross to net, map platform entities to IO lines via `platform_line_item_map`, flag anything that doesn't map cleanly.
- **Pace:** even pacing with the ±10% band from `io_terms`, plus a run-rate projection (runs out early / finishes short).
- **Policy:** sender authority, the 15% rule, retargeting cap, amendments vs reallocations.

Three processes: `apps/agent-gateway` (extract only), `apps/recommendation-service` (everything else under `src/features/`) and `apps/web` (review UI under `src/features/`).

## Where the LLM sits

| Job | LLM? |
|-----|------|
| Reading an email into a structured intent | Yes (Bedrock, or replay fixtures offline) |
| Spend, pacing, projections, policy, approval routing, apply | **Never** |
| Drafting client-facing wording | Optional, redacted input only |

I don't trust the model with numbers, authority or IO terms. Everything it returns is checked against the warehouse and the IO before it becomes a recommendation, and a bad extract fails validation instead of becoming a bad budget move. `redactForLlm` strips identifiers before any model call.

## How it fails

| Problem | What happens |
|---------|--------------|
| Missing vendor file | Run not ready; UI lists what's missing |
| Unmapped entity | Excluded or provisionally mapped, flagged with the dollar amount |
| Gateway or model down | Run still builds; failed extracts show as run flags |
| Unauthorized sender, cap breach, amendment, no written approval | Blocked, never applied |
| Numbers drift from source | `npm run verify` fails |
| Two people editing one run | Last write wins (JSON store, one user assumed) |

**Ops:** `packages/logging` (`@recommendation-generator/logging`) — shared by every backend service. Scoped prefixes (`orchestrator`, `extract`, `apply`, `http`), key business events, and HTTP access lines (health omitted). New microservices import the same package.

## Who sees and approves what

You only see, run and apply campaigns where you're on `account_team` (identity is an `X-AM-Email` header here, SSO groups in prod). Client approval follows the signed IO's Authorized Contacts; the IO wins when the warehouse disagrees.

## On Retool and Databricks

The split maps directly:

| Here | There |
|------|-------|
| `campaign_reference.db` + vendor CSVs | Databricks tables; vendor pulls land as bronze, mapped delivery as silver |
| `features/reconcile` + `features/pacing` | SQL/dbt models or a Databricks job, with the golden and tie-out checks as data tests |
| `features/policy` + `features/apply` | A small service (or Retool workflow) that Retool calls. I'd keep policy in tested code, not in UI queries |
| agent gateway | A Claude resource or workflow step that returns JSON intent only |
| `apps/web` | A Retool app: pacing table, one card per recommendation, approve/edit/reject buttons |
| Per-run JSON files (`run_store` volume) | A `weekly_runs` table with a version column |

## Running it across 50 campaigns

Everything is already keyed by campaign, with terms and contacts read from the warehouse. What changes:

- **Scheduled runs** per campaign once its files land, instead of hand-written manifests.
- **Real storage:** runs in a versioned table, audit in its own table.
- **Entity → IO line mapping** already runs from warehouse `platform_line_item_map` on every reconcile (`entity-mapper.ts`); fuzzy matches are provisional until confirmed. At scale, the ongoing work is **keeping that table current** (new ad groups, renames, test lines) via a trader/ops queue—not changing code per campaign.
- **Exceptions first:** the UI leads with campaigns that have blocked items or a line about to run out.

Not built on purpose: live platform pulls, SSO, DSP writes, runtime IO PDF parsing ([ASSUMPTIONS.md](../ASSUMPTIONS.md)).