import path from "node:path";
import { CampaignRepository, WarehouseSqlite } from "../../index.js";
import type { ServiceEnv } from "../../../env.js";
import type { StoredWeeklyRun } from "../../../common/store/run-store.js";

export type CampaignAccessResult =
  | { allowed: true; campaignId: number }
  | { allowed: false; reason: "not_found" | "forbidden" };

function candidateDbPath(env: ServiceEnv): string {
  return path.join(env.seedDir, "campaign_reference.db");
}

export function amIsOnCampaignTeam(
  warehouse: WarehouseSqlite,
  amEmail: string,
  campaignId: number,
): boolean {
  const normalized = amEmail.toLowerCase();
  return warehouse
    .getAccountTeam(campaignId)
    .some((m) => m.email.toLowerCase() === normalized);
}

export function resolveCampaignAccess(
  env: ServiceEnv,
  amEmail: string,
  campaignCode: string,
): CampaignAccessResult {
  const warehouse = new WarehouseSqlite(candidateDbPath(env));
  try {
    const repo = new CampaignRepository(warehouse);
    const match = repo
      .listCampaigns()
      .find((c) => c.campaignCode === campaignCode);
    if (!match) {
      return { allowed: false, reason: "not_found" };
    }
    if (!amIsOnCampaignTeam(warehouse, amEmail, match.campaignId)) {
      return { allowed: false, reason: "forbidden" };
    }
    return { allowed: true, campaignId: match.campaignId };
  } finally {
    warehouse.close();
  }
}

export function amCanAccessCampaignId(
  env: ServiceEnv,
  amEmail: string,
  campaignId: number,
): boolean {
  const warehouse = new WarehouseSqlite(candidateDbPath(env));
  try {
    return amIsOnCampaignTeam(warehouse, amEmail, campaignId);
  } finally {
    warehouse.close();
  }
}

export function amCanAccessRun(
  env: ServiceEnv,
  amEmail: string,
  run: StoredWeeklyRun,
): boolean {
  return amCanAccessCampaignId(env, amEmail, run.campaignId);
}