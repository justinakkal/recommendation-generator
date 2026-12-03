import {
  CampaignIngestionStatus,
  PacingStatus,
  type CampaignIngestionStatus as CampaignIngestionStatusType,
  type PacingStatus as PacingStatusType,
} from "@recommendation-generator/contracts";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function formatMoney(value: number | undefined): string {
  if (value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return usd.format(value);
}

export function formatPercent(value: number | undefined): string {
  if (value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return `${(value * 100).toFixed(1)}%`;
}

export function pacingLabel(status: PacingStatusType): string {
  switch (status) {
    case PacingStatus.behind:
      return "Behind";
    case PacingStatus.ahead:
      return "Ahead";
    case PacingStatus.on_track:
      return "On track";
    default:
      return status;
  }
}

export function ingestionBadge(
  status: CampaignIngestionStatusType | undefined,
): { label: string; className: string } {
  switch (status) {
    case CampaignIngestionStatus.ready:
      return { label: "Ready to run", className: "badge badge--ready" };
    case CampaignIngestionStatus.missing_inputs:
      return {
        label: "Missing weekly files",
        className: "badge badge--missing",
      };
    case CampaignIngestionStatus.partial:
      return { label: "Partial inputs", className: "badge badge--partial" };
    case CampaignIngestionStatus.failed:
      return { label: "Ingestion failed", className: "badge badge--missing" };
    default:
      return {
        label: status ?? "Unknown",
        className: "badge",
      };
  }
}