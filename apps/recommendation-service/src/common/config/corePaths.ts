import path from "node:path";
import { resolveRepoRoot } from "./paths.js";

export interface CorePaths {
  seedDir: string;
  runStoreDir: string;
  manifestsDir: string;
}

function resolvePathFromRepo(value: string | undefined, fallback: string): string {
  if (!value) {
    return fallback;
  }
  return path.isAbsolute(value) ? value : path.resolve(resolveRepoRoot(), value);
}

export function resolveCorePaths(env: NodeJS.ProcessEnv = process.env): CorePaths {
  const repoRoot = resolveRepoRoot();
  return {
    seedDir: resolvePathFromRepo(env.SEED_DIR, path.join(repoRoot, "data", "seed")),
    runStoreDir: resolvePathFromRepo(
      env.RUN_STORE_DIR,
      path.join(repoRoot, "data", "runs"),
    ),
    manifestsDir: resolvePathFromRepo(
      env.MANIFESTS_DIR,
      path.join(repoRoot, "manifests"),
    ),
  };
}