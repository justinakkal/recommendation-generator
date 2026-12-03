# Pacing & source tie-out (golden check) — HPO-HOL26

**Not** produced by `POST …/runs`. This file is overwritten by `npm run verify` as an integration check on the **bundled demo manifest** (`manifests/hpo-hol26-2026-11-22.json`). Weekly runs are stored as `{campaignId}_{runId}.json` in the run store; they do not emit a separate reconciliation markdown file.

The check fails if any line drifts from hand-summed totals, or if any source dollar can't be accounted for.

As-of date (manifest): **2026-11-22**

## Pacing summary

| Line | Channel | Budget | Spend | Expected | Variance | Status | Data as-of |
|------|---------|--------|-------|----------|----------|--------|------------|
| L01 | CTV | $180,000.00 | $52,000.00 | $67,500.00 | -23.0% | behind | 2026-11-22 |
| L02 | Online video | $90,000.00 | $34,200.00 | $33,750.00 | 1.3% | on_track | 2026-11-22 |
| L03 | Display | $70,000.00 | $33,900.00 | $26,250.00 | 29.1% | ahead | 2026-11-22 |
| L04 | Display | $40,000.00 | $19,100.00 | $15,000.00 | 27.3% | ahead | 2026-11-22 |
| L05 | Social | $60,000.00 | $16,800.00 | $21,428.57 | -21.6% | behind | 2026-11-21 |
| L06 | Audio | $40,000.00 | $10,025.57 | $15,000.00 | -33.2% | behind | 2026-11-22 |

## Pacing flags

- **L01 PROJECTED_UNDERSPEND**: At $2,476/day L01 finishes around $138,667, leaving about $41,333 unspent, which isn't billed (clause 7). Needs trader optimization or a budget move.
- **L03 BUDGET_EXHAUSTS_EARLY**: At $1,614/day L03 runs out of budget around 2026-12-15, before the flight ends 2026-12-27. Traders should slow it down, or budget has to move in.
- **L04 BUDGET_EXHAUSTS_EARLY**: At $910/day L04 runs out of budget around 2026-12-15, before the flight ends 2026-12-27. Traders should slow it down, or budget has to move in.
- **L04 RETARGETING_CAP_HEADROOM**: Retargeting cap is $48,000 (clause 5), so L04 can take at most $8,000 more budget.
- **L05 PROJECTED_UNDERSPEND**: At $840/day L05 finishes around $47,040, leaving about $12,960 unspent, which isn't billed (clause 7). Needs trader optimization or a budget move.
- **L06 PROJECTED_UNDERSPEND**: At $477/day L06 finishes around $26,735, leaving about $13,265 unspent, which isn't billed (clause 7). Needs trader optimization or a budget move.

## Data quality flags

- **PROVISIONAL_FUZZY_MAP**: Provisional map: "HPO_HOL26_OLV_OutdoorEnth" → suggested "HPO_HOL26_OLV_OutdoorEnthusiasts" (L02). Confirm with trader. ($34,200.00)
- **UNMAPPED_SPEND**: Unmapped spend excluded from pacing: HPO_HOL26_DISP_TEST_doNotUse ($412.18)
- **META_ALWAYS_ON_EXCLUDED**: Excluded Meta Always-On spend (H&P Always-On Brand - Lookalike) — maps to another IO (e.g. HPO-AO26), not this holiday flight. ($1,118.16)
- **META_ALWAYS_ON_EXCLUDED**: Excluded Meta Always-On spend (H&P Always-On Brand - Lookalike) — maps to another IO (e.g. HPO-AO26), not this holiday flight. ($1,055.58)
- **META_ALWAYS_ON_EXCLUDED**: Excluded Meta Always-On spend (H&P Always-On Brand - Lookalike) — maps to another IO (e.g. HPO-AO26), not this holiday flight. ($976.26)

## Source tie-out

Each raw file is re-summed directly and has to equal what was mapped to IO lines plus what was explicitly excluded.

| Platform | Raw total (net) | Mapped to lines | Excluded | Difference | How the raw total was taken |
|----------|-----------------|-----------------|----------|------------|------------------------------|
| trade_desk | $139,612.18 | $139,200.00 | $412.18 | $0.00 | 87 daily rows dated on or before 2026-11-22, "Spend (USD)" column |
| meta | $19,950.00 | $16,800.00 | $3,150.00 | $0.00 | 9 weekly ad set rows, "Amount spent (USD)" column |
| audio | $10,025.57 | $10,025.57 | $0.00 | $0.00 | vendor Totals row $11,529.41 gross (station rows sum to $11,529.41) / 1.15 = net |

### Every platform entity

| Platform | Entity | Net spend | Goes to |
|----------|--------|-----------|---------|
| audio | Podcasts - Outdoor & Adventure | $5,814.83 | L06 |
| audio | Streaming Radio - Top 40 / Country | $4,210.74 | L06 |
| meta | H&P Holiday Prospecting - Broad | $9,520.00 | L05 |
| meta | H&P Holiday Prospecting - Interest Outdoor | $7,280.00 | L05 |
| trade_desk | HPO_HOL26_CTV_PrimeAud_L01 | $52,000.00 | L01 |
| trade_desk | HPO_HOL26_DISP_Prospecting_L03 | $33,900.00 | L03 |
| trade_desk | HPO_HOL26_DISP_Retargeting_L04_v2 | $7,450.00 | L04 |
| trade_desk | HPO_HOL26_DISP_RT_L04 | $11,650.00 | L04 |
| trade_desk | HPO_HOL26_DISP_TEST_doNotUse | $412.18 | excluded (UNMAPPED_SPEND) |
| trade_desk | HPO_HOL26_OLV_OutdoorEnth | $34,200.00 | L02 (provisional) |
| meta | H&P Always-On Brand - Lookalike | $1,118.16 | excluded (META_ALWAYS_ON_EXCLUDED) |
| meta | H&P Always-On Brand - Lookalike | $1,055.58 | excluded (META_ALWAYS_ON_EXCLUDED) |
| meta | H&P Always-On Brand - Lookalike | $976.26 | excluded (META_ALWAYS_ON_EXCLUDED) |

## Golden check

All line totals match the hand-summed values, and every source dollar is accounted for.

Inputs:
- TTD: `data/seed/ttd_pacing_export_2026-11-22.csv`
- Meta: `data/seed/meta_ads_export_2026-11-21.csv`
- Audio: `data/seed/soundwave_audio_weekly_report.csv`
- DB: `data/seed/campaign_reference.db`
