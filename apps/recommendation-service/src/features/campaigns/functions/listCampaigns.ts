import path from "node:path";
import {
  CampaignIngestionStatus,
  type CampaignListItem,
} from "@recommendation-generator/contracts";
import { CampaignRepository, WarehouseSqlite } from "../../index.js";
import { amIsOnCampaignTeam } from "./am-access.js";
import { getServiceRunStore } from "../../../common/store/run-store.js";
import type { ServiceEnv } from "../../../env.js";

/**
 * Campaign list for the AM shell: warehouse catalog ∩ account_team.
 * Response shape matches `CampaignListItemSchema` (flat ingestion status + week ending).
 */
export function listCampaigns(env: ServiceEnv, amEmail: string): CampaignListItem[] {
  const dbPath = path.join(env.seedDir, "campaign_reference.db");
  const warehouse = new WarehouseSqlite(dbPath);
  const repo = new CampaignRepository(warehouse);
  const catalog = getServiceRunStore(env.runStoreDir).getCatalog();
  const jobs = catalog.ingestionJobsByCode;

  let campaigns = repo.listCampaigns();
  campaigns = campaigns.filter((c) =>
    amIsOnCampaignTeam(warehouse, amEmail, c.campaignId),
  );
  warehouse.close();

  return campaigns.map((summary) => {
    const job = jobs[summary.campaignCode] ?? null;
    return {
      campaignId: summary.campaignId,
      campaignCode: summary.campaignCode,
      campaignName: summary.campaignName,
      ioNumber: summary.ioNumber,
      ingestionStatus:
        job?.status ?? CampaignIngestionStatus.missing_inputs,
      weekEnding: job?.asOfDate,
    };
  });
}