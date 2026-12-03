import Database from "better-sqlite3";
import type {
  CampaignSummary,
  ClientContact,
  IoLineItem,
  IoTerms,
} from "@recommendation-generator/contracts";
import { resolveWarehouseDbPath } from "../../../../common/config/paths.js";

export interface PlatformMappingRow {
  mapId: number;
  lineItemId: number;
  ioLineCode: string;
  campaignId: number;
  platform: string;
  entityType: string;
  platformEntityId: string;
  platformEntityName: string;
  isActive: number;
}

export interface AccountTeamMember {
  accountTeamId: number;
  campaignId: number;
  fullName: string;
  email: string;
  teamRole: string;
  isPrimary: number;
}

/**
 * Read-only SQLite warehouse scoped by campaign_id.
 */
export class WarehouseSqlite {
  private readonly db: Database.Database;

  constructor(dbPath?: string) {
    this.db = new Database(resolveWarehouseDbPath(dbPath), { readonly: true });
  }

  close(): void {
    this.db.close();
  }

  listCampaigns(): CampaignSummary[] {
    const rows = this.db
      .prepare(
        `SELECT campaign_id, campaign_code, campaign_name, io_number,
                flight_start, flight_end, total_net_budget, currency
         FROM campaigns
         ORDER BY campaign_code`,
      )
      .all() as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      campaignId: r.campaign_id as number,
      campaignCode: r.campaign_code as string,
      campaignName: r.campaign_name as string,
      ioNumber: r.io_number as string,
      flightStart: String(r.flight_start).slice(0, 10),
      flightEnd: String(r.flight_end).slice(0, 10),
      totalNetBudget: Number(r.total_net_budget),
      currency: r.currency as string,
    }));
  }

  getCampaignByCode(campaignCode: string): CampaignSummary | null {
    const row = this.db
      .prepare(
        `SELECT campaign_id, campaign_code, campaign_name, io_number,
                flight_start, flight_end, total_net_budget, currency
         FROM campaigns WHERE campaign_code = ?`,
      )
      .get(campaignCode) as Record<string, unknown> | undefined;

    if (!row) return null;
    return {
      campaignId: row.campaign_id as number,
      campaignCode: row.campaign_code as string,
      campaignName: row.campaign_name as string,
      ioNumber: row.io_number as string,
      flightStart: String(row.flight_start).slice(0, 10),
      flightEnd: String(row.flight_end).slice(0, 10),
      totalNetBudget: Number(row.total_net_budget),
      currency: row.currency as string,
    };
  }

  getLineItems(campaignId: number): IoLineItem[] {
    const rows = this.db
      .prepare(
        `SELECT line_item_id, campaign_id, io_line_code, placement_name,
                channel, platform, net_budget, flight_start, flight_end
         FROM io_line_items
         WHERE campaign_id = ?
         ORDER BY io_line_code`,
      )
      .all(campaignId) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      lineItemId: r.line_item_id as number,
      campaignId: r.campaign_id as number,
      ioLineCode: r.io_line_code as string,
      placementName: r.placement_name as string,
      channel: r.channel as string,
      platform: r.platform as string,
      netBudget: Number(r.net_budget),
      flightStart: String(r.flight_start).slice(0, 10),
      flightEnd: String(r.flight_end).slice(0, 10),
    }));
  }

  getIoTerms(campaignId: number): IoTerms {
    const rows = this.db
      .prepare(
        `SELECT param_name, param_value
         FROM io_terms
         WHERE campaign_id = ? AND param_name IS NOT NULL`,
      )
      .all(campaignId) as Array<{ param_name: string; param_value: string }>;

    const map = new Map(rows.map((r) => [r.param_name, r.param_value]));

    const authorizedRaw = map.get("authorized_contacts") ?? "";
    const authorizedContactNames = authorizedRaw
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);

    return {
      pacingTolerance: Number(map.get("pacing_tolerance") ?? 0.1),
      maxUnapprovedReallocation: Number(
        map.get("max_unapproved_reallocation") ?? 0.15,
      ),
      authorizedContactNames,
      retargetingCap: map.get("retargeting_cap")
        ? Number(map.get("retargeting_cap"))
        : undefined,
    };
  }

  getClientContacts(campaignId: number, advertiserId?: number): ClientContact[] {
    const advId =
      advertiserId ??
      (
        this.db
          .prepare(`SELECT advertiser_id FROM campaigns WHERE campaign_id = ?`)
          .get(campaignId) as { advertiser_id: number }
      ).advertiser_id;

    const allRows = this.db
      .prepare(
        `SELECT contact_id, full_name, email, approval_authority,
                campaign_id, is_active
         FROM client_contacts
         WHERE is_active = 1
           AND (campaign_id = ? OR (campaign_id IS NULL AND advertiser_id = ?))`,
      )
      .all(campaignId, advId) as Array<Record<string, unknown>>;

    return allRows.map((r) => ({
      contactId: r.contact_id as number,
      fullName: r.full_name as string,
      email: (r.email as string).toLowerCase(),
      approvalAuthority: r.approval_authority as ClientContact["approvalAuthority"],
      campaignId: r.campaign_id as number | null,
      isActive: Boolean(r.is_active),
    }));
  }

  getPlatformMappings(campaignId: number): PlatformMappingRow[] {
    const rows = this.db
      .prepare(
        `SELECT m.map_id, m.line_item_id, ili.io_line_code, ili.campaign_id,
                m.platform, m.entity_type, m.platform_entity_id,
                m.platform_entity_name, m.is_active
         FROM platform_line_item_map m
         JOIN io_line_items ili ON m.line_item_id = ili.line_item_id
         WHERE ili.campaign_id = ?
         ORDER BY ili.io_line_code, m.platform_entity_name`,
      )
      .all(campaignId) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      mapId: r.map_id as number,
      lineItemId: r.line_item_id as number,
      ioLineCode: r.io_line_code as string,
      campaignId: r.campaign_id as number,
      platform: r.platform as string,
      entityType: r.entity_type as string,
      platformEntityId: r.platform_entity_id as string,
      platformEntityName: r.platform_entity_name as string,
      isActive: r.is_active as number,
    }));
  }

  getAccountTeam(campaignId: number): AccountTeamMember[] {
    const rows = this.db
      .prepare(
        `SELECT account_team_id, campaign_id, full_name, email, team_role, is_primary
         FROM account_team
         WHERE campaign_id = ? AND is_active = 1`,
      )
      .all(campaignId) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      accountTeamId: r.account_team_id as number,
      campaignId: r.campaign_id as number,
      fullName: r.full_name as string,
      email: (r.email as string).toLowerCase(),
      teamRole: r.team_role as string,
      isPrimary: r.is_primary as number,
    }));
  }

  getMappingForEntityName(
    entityName: string,
    campaignId: number,
  ): PlatformMappingRow | null {
    const exact = this.getPlatformMappings(campaignId).find(
      (m) => m.platformEntityName === entityName && m.isActive,
    );
    return exact ?? null;
  }

  findMappingOwnerCampaign(
    entityName: string,
    excludeCampaignId: number,
  ): { campaignCode: string; ioLineCode: string } | null {
    const row = this.db
      .prepare(
        `SELECT c.campaign_code, ili.io_line_code
         FROM platform_line_item_map m
         JOIN io_line_items ili ON m.line_item_id = ili.line_item_id
         JOIN campaigns c ON ili.campaign_id = c.campaign_id
         WHERE m.platform_entity_name = ?
           AND ili.campaign_id != ?
           AND m.is_active = 1
         LIMIT 1`,
      )
      .get(entityName, excludeCampaignId) as
      | { campaign_code: string; io_line_code: string }
      | undefined;

    if (!row) return null;
    return { campaignCode: row.campaign_code, ioLineCode: row.io_line_code };
  }
}