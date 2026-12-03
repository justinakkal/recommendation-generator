import "../../configureNodeConfig.js";
import config from "config";

export type ExtractMode = "replay" | "bedrock" | "auto";

export function resolveExtractMode(): ExtractMode {
  const raw = String(config.get<string>("extract.mode") ?? "auto").toLowerCase();
  if (raw === "bedrock" || raw === "replay" || raw === "auto") {
    return raw;
  }
  return "auto";
}

/** True when Bedrock should be attempted (auto + env, or explicit bedrock). */
export function shouldUseBedrock(mode: ExtractMode): boolean {
  if (mode === "replay") {
    return false;
  }
  return isBedrockConfigured();
}

/** Region + enable flag from config; AWS keys only via `.env` → SDK default chain. */
export function isBedrockConfigured(): boolean {
  const region = bedrockRegion();
  if (!region) {
    return false;
  }
  const enabled = config.get("aws.bedrockEnabled");
  if (enabled === false || enabled === "false") {
    return false;
  }
  return true;
}

export function bedrockModelId(): string {
  return config.get<string>("aws.modelId");
}

export function bedrockRegion(): string {
  return (
    config.get<string>("aws.region") ||
    process.env.AWS_DEFAULT_REGION ||
    ""
  );
}