import {
  RecommendationStatus,
  RecommendationType,
  type Recommendation,
} from "@recommendation-generator/contracts";

/** Whether Approve / Edit / Reject should be hidden for this recommendation. */
export function isRecommendationActionTerminal(rec: Recommendation): boolean {
  return (
    rec.status === RecommendationStatus.executed ||
    rec.status === RecommendationStatus.rejected ||
    rec.status === RecommendationStatus.approved ||
    rec.type === RecommendationType.informational ||
    (rec.status === RecommendationStatus.blocked &&
      rec.type === RecommendationType.blocked)
  );
}