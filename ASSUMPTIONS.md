# Assumptions

These are the decisions the code actually implements — not aspirational prod design. Fictional data only. Deeper prod notes live in [deliverables/architecture.md](deliverables/architecture.md).

## What’s in the box vs on paper

**Built and testable**

- Reconcile pacing from vendor files + warehouse
- IO policy (15% rule, retargeting cap, unauthorized senders, amendments)
- Recommendations from email + optional pacing-driven shifts
- AM review: approve / edit / reject / apply
- Minimal UI, Docker, replay-based email extract, verification report

**Described but not fully built**

- Real vendor connectors and nightly auto-pull
- Production SSO (we stub auth with `X-AM-Email`)
- MCP tooling for external agents
- Heavy governance automation beyond campaign scoping + `redactForLlm`

**Explicitly not in scope**

- Retool/Databricks wiring (how it would map is in [deliverables/architecture.md](deliverables/architecture.md)), live DSP APIs, K8s, runtime PDF IO parsing

## Stack

- npm workspaces, TypeScript, Hono API, Vite React UI
- Seed data at `data/seed/` (`SEED_DIR`)
- Email extract: `apps/agent-gateway`, Bedrock optional; **`AGENT_EXTRACT_MODE=auto`** falls back to replay fixtures when AWS isn’t there

## Product behavior

- **Campaigns:** Everything in the warehouse shows in the picker; only **HPO-HOL26** has a full manifest for **2026-11-22**. Others say which weekly files are missing — we don’t invent spend.
- **Run-rate projections:** Each line's spend to date ÷ days elapsed, carried to flight end. Straight line, no seasonality. Good enough to say "this runs out around Dec 15" or "this leaves ~$13k unspent", not a forecast.
- **Pacing shifts:** At most one per run. It moves budget **from** the line projected to leave the most unspent **to** the line projected to run out earliest, capped at 15% of the source (no client approval needed). Moving money into a line that's already behind just makes the gap bigger, so it never does that. Lines a client asked about this week are left alone so the tool doesn't fight the client's request.
- **Agent vs service:** Gateway only **extracts** email shape. Service **validates**, does math, and **applies**. The agent never writes budgets.
- **Apply:** Updates an in-run ledger after human approval. No real ad-platform APIs.

## Data quality (default handling)

| Situation | What we do |
|-----------|------------|
| Unmapped platform entity | Exclude from pacing; flag dollar amount |
| Near-miss name on map | Suggest a match; flag for trader confirmation |
| Spend on another IO’s entity | Exclude; note which IO |
| IO names approvers vs DB | **Signed IO wins**; warn on mismatch |
| Sources with different as-of dates | Pace each line on its own last date; show it in UI |
| Meta “Always-On” on another IO | Exclude from holiday flight pacing |

## Email, approval, and access

- **Email as written approval:** A request from an Authorized Contact counts as the "prior written approval" clause 3 asks for, but only for what it says. If the AM edits the amount up or changes the lines, the approval drops and apply refuses until there's new approval. The AM still clicks approve before anything moves.
- **Apply needs approval on file:** Apply refuses any move whose approval is still `needs_approval`, not just ones that are blocked.
- **Old requests:** Anything more than 7 days old gets a "check it hasn't already been done" flag. The tool can't see the platforms' change history.
- **Retargeting cap:** Checked against the retargeting line's budget after the move, not spend to date. For HPO, L04 at $55k plans to spend past a $48k cap even if only $19k has gone out so far.
- **Prod caveat:** Legal/commercial needs to bless “email alone” vs formal capture for big moves — called out in rollout too.
- **Routing:** Approvers and thresholds come from `io_terms` + contacts + availability in email thread — no hard-coded people in code.
- **Contacts:** Campaign-scoped rows win over duplicate advertiser-global rows.
- **RBAC (prototype):** You see campaigns where your `X-AM-Email` appears on `account_team`. Prod would tie this to SSO groups.
- **Gateway down on run create:** Run still builds; failed extracts become `runFlags` on the run.
- **Dana out next week:** Doesn't undo approval she already gave on Nov 12. Availability only matters when the tool has to suggest who to *ask*, and then it ranks available, on-thread contacts first (Priya).

## Runs and storage

- **Persistence:** JSON files in `RUN_STORE_DIR`: `run-catalog.json` plus one `{campaignId}_{runId}.json` per weekly run. Under Docker that's the named `run_store` volume (kept out of the repo); under `npm run dev:local` it's `data/runs/`. `npm run demo:reset` clears both. Prototype only — production would use a versioned table behind the same store interface.
- **Concurrency:** Built for **one person at a time** on a laptop. No optimistic locking; concurrent PATCH/apply can last-write-wins; crash mid-write can corrupt JSON until you reset. See [deliverables/architecture.md](deliverables/architecture.md) for moving to a versioned table.

## Policy spot-checks (HPO sample week)

These are covered by tests, not one-off hacks:

- Dana 12 Nov: $20k L06→L01, 50% of L06. Her email is the written approval, so it's ready to approve, flagged as 10 days old and as asking CTV to spend 1.7x its current daily rate
- Jordan 18 Nov: blocked twice: not an Authorized Contact, and L04 would go to $55k against a $48k cap
- Dana 20 Nov: amendment; needs a re-signed IO, not a reallocation
- Pacing shift: $9k L05→L03 (projected underspend into a line that runs out early)

## Governance (what exists today)

- APIs scoped by campaign
- `redactForLlm` before model calls in the gateway
- No real client data in git; secrets in `.env` only