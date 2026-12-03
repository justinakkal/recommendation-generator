import type {
  ApplyApprovedResult,
  CampaignListItem,
  PacingRow,
  Recommendation,
  RunFlag,
  WeeklyRunStatus,
} from "@recommendation-generator/contracts";

export type { CampaignListItem, RunFlag };

export interface CampaignsResponse {
  campaigns: CampaignListItem[];
  amEmail?: string;
}

export interface CreateRunRequest {
  weekEnding: string;
}

export interface WeeklyRunRef {
  runId: string;
  campaignCode: string;
  asOfDate: string;
  status: WeeklyRunStatus;
}

export interface CreateRunResponse {
  run: WeeklyRunRef;
  manifestLoaded?: boolean;
}

export interface RunDetailResponse {
  runId: string;
  campaignCode: string;
  asOfDate: string;
  status: WeeklyRunStatus;
  pacing: PacingRow[];
  recommendations: Recommendation[];
  runFlags?: RunFlag[];
}

export type RecommendationPatchBody =
  | { action: "approve" }
  | { action: "reject" }
  | ({ action: "edit" } & Partial<
      Pick<Recommendation, "amount" | "sourceLine" | "targetLine">
    >);

export type { ApplyApprovedResult };