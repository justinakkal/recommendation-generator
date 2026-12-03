import type {
  CampaignSummary,
  ClientContact,
  IoLineItem,
  IoTerms,
} from "@recommendation-generator/contracts";
import {
  WarehouseSqlite,
  type AccountTeamMember,
  type PlatformMappingRow,
} from "./sqlite.js";

export interface CampaignContext {
  summary: CampaignSummary;
  lineItems: IoLineItem[];
  terms: IoTerms;
  contacts: ClientContact[];
  mappings: PlatformMappingRow[];
  accountTeam: AccountTeamMember[];
}

/**
 * Campaign-scoped read facade over the warehouse.
 */
export class CampaignRepository {
  constructor(private readonly warehouse: WarehouseSqlite) {}

  listCampaigns(): CampaignSummary[] {
    return this.warehouse.listCampaigns();
  }

  loadContext(campaignCode: string): CampaignContext | null {
    const summary = this.warehouse.getCampaignByCode(campaignCode);
    if (!summary) return null;

    return {
      summary,
      lineItems: this.warehouse.getLineItems(summary.campaignId),
      terms: this.warehouse.getIoTerms(summary.campaignId),
      contacts: this.warehouse.getClientContacts(summary.campaignId),
      mappings: this.warehouse.getPlatformMappings(summary.campaignId),
      accountTeam: this.warehouse.getAccountTeam(summary.campaignId),
    };
  }
}