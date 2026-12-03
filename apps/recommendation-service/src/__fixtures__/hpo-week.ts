import path from "node:path";
import { resolveRepoRoot } from "../common/config/paths.js";
import { loadManifest } from "../features/reconciliation/manifest/services/run-manifest.js";
import {
  executeManifestReconcile,
  type ReconcileResult,
} from "../features/reconciliation/reconcile/services/weekly-reconcile.js";

/** Demo manifest on disk — tests and `npm run verify` only. */
export function loadHpoDemoManifest() {
  return loadManifest(
    path.join(
      resolveRepoRoot(),
      "manifests",
      "hpo-hol26-2026-11-22.json",
    ),
  );
}

export function reconcileHpoDemoWeek(): ReconcileResult {
  return executeManifestReconcile(loadHpoDemoManifest());
}