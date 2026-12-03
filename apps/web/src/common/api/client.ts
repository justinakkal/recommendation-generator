import {
  CampaignIngestionStatus,
  type CampaignListItem,
  type Recommendation,
} from "@recommendation-generator/contracts";
import type {
  ApplyApprovedResult,
  CampaignsResponse,
  CreateRunRequest,
  CreateRunResponse,
  RecommendationPatchBody,
  RunDetailResponse,
} from "./types";

type ApplyRunResponse = ApplyApprovedResult;

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Base URL for recommendation-service (see `vite.config` proxy `/api`). */
export function getApiBase(): string {
  const fromEnv =
    import.meta.env.VITE_API_URL ?? import.meta.env.VITE_API_BASE_URL;
  if (fromEnv && String(fromEnv).trim()) {
    return String(fromEnv).replace(/\/$/, "");
  }
  if (import.meta.env.DEV) {
    return "/api";
  }
  return "http://localhost:3600";
}

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text) {
    return {} as T;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError("Invalid JSON response from API", res.status);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { amEmail?: string } = {},
): Promise<T> {
  const { amEmail, headers: initHeaders, ...rest } = options;
  const headers = new Headers(initHeaders);
  if (amEmail) {
    headers.set("X-AM-Email", amEmail);
  }
  if (rest.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(`${getApiBase()}${path}`, { ...rest, headers });
  } catch (err) {
    const hint =
      "Could not reach the recommendation API. Start recommendation-service on port 3600 or set VITE_API_URL.";
    throw new ApiError(
      err instanceof Error ? `${hint} (${err.message})` : hint,
      0,
    );
  }

  if (!res.ok) {
    const body = await res.text();
    throw new ApiError(
      body || `Request failed (${res.status})`,
      res.status,
    );
  }

  return parseJson<T>(res);
}

/** Older responses nested `ingestionJob`; normalize to `CampaignListItem`. */
type LegacyCampaign = CampaignListItem & {
  ingestionJob?: {
    status?: CampaignListItem["ingestionStatus"];
    asOfDate?: string;
  } | null;
};

function normalizeCampaign(c: LegacyCampaign): CampaignListItem {
  if (c.ingestionStatus !== undefined) {
    return c;
  }
  return {
    ...c,
    ingestionStatus:
      c.ingestionJob?.status ?? CampaignIngestionStatus.missing_inputs,
    weekEnding: c.weekEnding ?? c.ingestionJob?.asOfDate,
  };
}

export async function fetchCampaigns(amEmail?: string) {
  const data = await apiFetch<
    CampaignsResponse | CampaignsResponse["campaigns"] | LegacyCampaign[]
  >("/campaigns", { amEmail });
  const list = Array.isArray(data) ? data : (data.campaigns ?? []);
  return { campaigns: list.map(normalizeCampaign) };
}

export async function createWeeklyRun(
  campaignCode: string,
  body: CreateRunRequest,
  amEmail?: string,
) {
  const res = await apiFetch<CreateRunResponse>(
    `/campaigns/${encodeURIComponent(campaignCode)}/runs`,
    {
      method: "POST",
      body: JSON.stringify(body),
      amEmail,
    },
  );
  return {
    runId: res.run.runId,
    campaignCode: res.run.campaignCode,
    asOfDate: res.run.asOfDate,
    status: res.run.status,
  };
}

export function fetchRun(runId: string, amEmail?: string) {
  return apiFetch<RunDetailResponse>(`/runs/${encodeURIComponent(runId)}`, {
    amEmail,
  });
}

export function patchRecommendation(
  runId: string,
  recommendationId: string,
  body: RecommendationPatchBody,
  amEmail?: string,
) {
  return apiFetch<{ recommendation: Recommendation }>(
    `/runs/${encodeURIComponent(runId)}/recommendations/${encodeURIComponent(recommendationId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(body),
      amEmail,
    },
  );
}

export function applyApprovedRun(runId: string, amEmail?: string) {
  return apiFetch<ApplyRunResponse>(
    `/runs/${encodeURIComponent(runId)}/apply`,
    { method: "POST", amEmail },
  );
}