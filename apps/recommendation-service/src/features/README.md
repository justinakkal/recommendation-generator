# Features layout

Seven top-level folders (not seventeen). Same idea as campaigns-service: each slice has **`*Controller.ts`**, **`functions/`**, **`services/`**, and **`models/`** where needed.

```
features/
├── campaigns/          HTTP — list campaigns, start a weekly run
├── runs/               HTTP — get run, patch recs, apply
├── validate/           HTTP — ad-hoc validate intent / reallocation
├── health/             HTTP — liveness + seed stats
├── reconciliation/     Data in: ingest → map → manifest → reconcile → pace (warehouse)
├── run-engine/         Decisions: policy, intent validation, draft recs, apply math
└── platform/           bootstrap: seed demo DB, verification report
```

**Where to start**

| Task | Go here |
|------|---------|
| Add a route | `campaigns/`, `runs/`, `validate/`, or `health/` → `*Controller.ts` + `functions/` |
| Vendor CSV / email parse | `reconciliation/ingest/` |
| IO line mapping | `reconciliation/mapping/functions/` |
| Pacing math | `reconciliation/pacing/` |
| IO policy flags | `run-engine/policy/` |
| Email → recommendation cards | `run-engine/recommendations/services/recommendation-builder.ts` |
| Shared exports for tests/scripts | `index.ts` (barrel) |

Cross-feature imports: prefer `../../index.js` from domain code, or explicit paths within `reconciliation/` / `run-engine/`.