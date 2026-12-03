# Recommendations — HPO-HOL26, week ending Sunday 22 Nov 2026

This is what the tool produces for the bundled week: the pacing view, the four recommendations, every flag they carry, and how I checked the numbers against the source files. Each run you create is stored as its own `{campaignId}_{runId}.json` in the run store.

| | |
|--|--|
| Campaign | `HPO-HOL26`, IO `MIQ-IO-26-04471` (fictional), $480,000 net, Nov 2 to Dec 27 (56 days) |
| As-of | Sunday 2026-11-22, day 21 of 56 |
| Inputs | [`manifests/hpo-hol26-2026-11-22.json`](../manifests/hpo-hol26-2026-11-22.json) |
| Number check | [`reports/reconciliation_2026-11-22.md`](../reports/reconciliation_2026-11-22.md) — golden check from `npm run verify`, not emitted by each `POST /runs` |
| Reproduce | `POST /campaigns/HPO-HOL26/runs` with `{ "asOfDate": "2026-11-22" }`, or "Run week" in the UI |

## Pacing

Expected spend is even pacing per line: budget × days elapsed ÷ line flight days (from the warehouse). On track uses ±`pacing_tolerance` from `io_terms` (HPO: 10%, clause 2).

| Line | Placement | Budget | Spend | Expected | Var | Status | Data as-of |
|------|-----------|--------|-------|----------|-----|--------|------------|
| L01 | CTV | $180,000 | $52,000 | $67,500 | -23% | behind | 11-22 |
| L02 | OLV | $90,000 | $34,200 | $33,750 | +1% | on track | 11-22 |
| L03 | Display prospecting | $70,000 | $33,900 | $26,250 | +29% | ahead | 11-22 |
| L04 | Display retargeting | $40,000 | $19,100 | $15,000 | +27% | ahead | 11-22 |
| L05 | Social | $60,000 | $16,800 | $21,429 | -22% | behind | 11-21 |
| L06 | Audio | $40,000 | $10,026 | $15,000 | -33% | behind | 11-22 |

Meta only runs to Nov 21, so L05 is paced over 20 days instead of 21.

**What the run rates say** (spend to date ÷ days elapsed, carried to Dec 27):

- **L03 and L04 run out of budget around Dec 15**, 12 days early. L04 can take at most $8,000 more before it hits the $48,000 retargeting cap (clause 5).
- **L01, L05 and L06 finish short**: about $41.3k, $13.0k and $13.3k unspent. Unspent budget isn't billed (clause 7), so this is revenue at risk.

**Data quality flags:**

- `HPO_HOL26_OLV_OutdoorEnth` isn't in the mapping table. It's a truncated name for `..._OutdoorEnthusiasts`, so I count it on L02 but mark it provisional until a trader confirms.
- `HPO_HOL26_DISP_TEST_doNotUse` ($412.18) is excluded as unmapped.
- Meta "Always-On" ad sets ($3,150 across three weeks) belong to a different IO and are excluded.
- The warehouse gives Chris Navarro approval authority, but the signed IO doesn't name him. The IO wins.

## The four recommendations

### 1. Dana: move $20,000 from Audio (L06) to CTV (L01). Ready to approve.

Email `01_2026-11-12`. $20k is 50% of L06's $40k, well over the 15% limit in clause 3, so it needs prior written approval from an Authorized Contact. Dana is one, and her email says "consider this our written approval", so **approval is on file**. Her being out the week of Nov 23 doesn't change that, because she already gave it.

| Flag | Why |
|------|-----|
| `REALLOCATION_THRESHOLD` | 50% of source line, over 15% |
| `STALE_REQUEST` | Sent 10 days before this run. Check the platform and the thread before applying, in case it's already been done |
| `TARGET_UNDER_PACING` | CTV is already 23% behind. With +$20k it needs $4,229/day for the last 35 days vs $2,476/day now (1.7x). Confirm traders can actually deliver it |
| `SOURCE_RUNS_OUT_EARLY` | L06 drops to $20k with $9,974 left. At $477/day it runs out around Dec 13, so traders need to slow it to $285/day |
| `RELATED_REQUEST` | Dana's flight extension (email 03) also changes L01. Decide both together |

The Chris Navarro authority mismatch is shown once at the top of the run, not on each card.

If the AM edits the amount above $20k or changes the lines, Dana's approval no longer covers it and apply is refused until new written approval exists.

### 2. Jordan: move $15,000 from display prospecting (L03) to retargeting (L04). Blocked.

Email `02_2026-11-18`. Two separate reasons, either one enough:

| Flag | Why |
|------|-----|
| `UNAUTHORIZED_REQUESTER` | Jordan isn't an Authorized Contact (clause 4; `approval_authority = none`). He says he's going direct because Dana is busy, so there's no approval behind it |
| `RETARGETING_CAP` | L04 budget would become $55,000; the cap is $48,000. At most $8,000 can move in |
| `REALLOCATION_THRESHOLD` | 21% of L03, so it would also need written approval |
| `SOURCE_RUNS_OUT_EARLY` | L03 already runs out around Dec 15. Taking $15k moves that to around Dec 6 |

Suggested reply: thank Jordan, explain the cap, and offer up to $8k into retargeting if Dana or Priya confirm in writing, sourced from an underspending line rather than L03.

### 3. Dana: extend CTV through Jan 3. Not a reallocation.

Email `03_2026-11-20`. Changing flight dates is an amendment (clause 6) and needs a re-signed IO. The tool can't apply it. In the warehouse, Priya has amendment authority and Dana has reallocation only, and Dana is out next week. So this is a conversation for the AM to start with Priya, not a button. The card carries `RELATED_REQUEST` pointing at Dana's $20k move into L01: if the flight is extended, L01's pacing math changes. The tool links the two but doesn't re-plan either one.

### 4. Pacing shift: move $9,000 from Social (L05) to display prospecting (L03). Ready to approve.

No client email. L05 is on track to leave about $12,960 unspent, and L03 runs out around Dec 15. $9,000 is exactly 15% of L05's $60k, the most allowed without client approval. I deliberately left L01 and L06 out because Dana's request already moves money between them this week. L04 isn't used because of the cap.

The shift doesn't replace trader work: L05 should still be optimized. It just stops money going unbilled.

## How I checked the numbers

`npm run verify` writes [`reports/reconciliation_2026-11-22.md`](../reports/reconciliation_2026-11-22.md) and fails if any of these break:

1. **Every source dollar is accounted for.** Each raw file is re-summed directly from its spend column, and the total has to equal what was mapped to IO lines plus what was explicitly excluded:

   | Source | Raw total | On IO lines | Excluded |
   |--------|-----------|-------------|----------|
   | Trade Desk (87 daily rows) | $139,612.18 | $139,200.00 | $412.18 test ad group |
   | Meta (9 weekly rows) | $19,950.00 | $16,800.00 | $3,150.00 Always-On |
   | Soundwave | $11,529.41 gross ÷ 1.15 = $10,025.57 net | $10,025.57 | none |

   The Soundwave figure is the vendor's own Totals row, cross-checked against its station rows.
2. **Line totals match the ones I summed by hand** from the CSVs while building (golden values in `verify.ts` and `pacing-golden.test.ts`).
3. **Every platform entity is listed** with where its spend went, so a trader can scan the mapping in one table.

Policy outcomes for all three emails and the pacing shift are pinned in `policy-pack.test.ts` and `recommendation-policy.test.ts`.

## After review

Approve, edit or reject each card. Edits re-run policy against this run's pacing snapshot. **Apply** only moves approved or edited reallocations and pacing shifts, and only when approval is `not_needed` or written approval is on file. Blocked and informational cards never touch the ledger.