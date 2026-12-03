import path from "node:path";

import "./configureNodeConfig.js";
import config from "config";
import { resolveRepoRoot } from "./common/config/paths.js";

const repoRoot = resolveRepoRoot();

export interface ServiceEnv {
  port: number;
  seedDir: string;
  runStoreDir: string;
  manifestsDir: string;
  agentGatewayUrl: string;
  skipSeedOnStartup: boolean;
  defaultAmEmail: string;
}

function resolveRepoPath(value: string): string {
  return path.isAbsolute(value) ? value : path.resolve(repoRoot, value);
}

export function loadEnv(): ServiceEnv {
  const skipRaw = config.get("seed.skipOnStartup");
  const skipSeedOnStartup =
    skipRaw === true || skipRaw === "true" || skipRaw === "1";

  return {
    port: Number(config.get<number>("api.port")),
    seedDir: resolveRepoPath(config.get<string>("paths.seedDir")),
    runStoreDir: resolveRepoPath(config.get<string>("paths.runStoreDir")),
    manifestsDir: resolveRepoPath(config.get<string>("paths.manifestsDir")),
    agentGatewayUrl: String(config.get<string>("agentGatewayUrl")).replace(
      /\/$/,
      "",
    ),
    skipSeedOnStartup,
    defaultAmEmail: config.get<string>("auth.defaultAmEmail"),
  };
}