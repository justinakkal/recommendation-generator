import { z } from "zod";

/**
 * Recommendation flags set at build time that are kept when policy is re-run.
 */
export const RecommendationSourceFlagCodeSchema = z.enum([
  "PACING_DRIVEN",
  "AMENDMENT",
  "STALE_REQUEST",
  "RELATED_REQUEST",
]);

/** Structured validation / policy / apply errors and warnings. */
export const ValidationIssueCodeSchema = z.enum([
  "NOT_APPLICABLE",
  "INVALID_REC",
  "UNKNOWN_CAMPAIGN",
  "UNKNOWN_RUN",
  "AMENDMENT_REQUIRED",
  "UNAUTHORIZED_REQUESTER",
  "IO_DB_AUTHORITY_MISMATCH",
  "UNKNOWN_LINE",
  "EXCEEDS_LINE_BUDGET",
  "REALLOCATION_THRESHOLD",
  "RETARGETING_CAP",
  "RETARGETING_CAP_APPROACHING",
  "TARGET_UNDER_PACING",
  "SOURCE_RUNS_OUT_EARLY",
  "UNKNOWN_SENDER",
  "INTENT_AMENDMENT",
  "SENDER_NOT_AUTHORIZED",
  "UNRESOLVED_SOURCE",
  "UNRESOLVED_TARGET",
  "MISSING_AMOUNT",
  "APPROVAL_BLOCKED",
  "INSUFFICIENT_SOURCE",
  "POLICY_BLOCKED",
  "APPROVAL_NOT_ON_FILE",
]);

/** Pacing reconciliation, mapping, and ingest data-quality flags. */
export const DataQualityFlagCodeSchema = z.enum([
  "BUDGET_EXHAUSTS_EARLY",
  "RETARGETING_CAP_HEADROOM",
  "PROJECTED_UNDERSPEND",
  "PROVISIONAL_FUZZY_MAP",
  "OTHER_IO_MAPPED",
  "UNMAPPED_SPEND",
  "META_ALWAYS_ON_EXCLUDED",
]);

export const RecommendationFlagCodeSchema = z.union([
  ValidationIssueCodeSchema,
  RecommendationSourceFlagCodeSchema,
]);

export type RecommendationSourceFlagCode = z.infer<
  typeof RecommendationSourceFlagCodeSchema
>;
export type ValidationIssueCode = z.infer<typeof ValidationIssueCodeSchema>;
export type DataQualityFlagCode = z.infer<typeof DataQualityFlagCodeSchema>;
export type RecommendationFlagCode = z.infer<typeof RecommendationFlagCodeSchema>;

export const RecommendationSourceFlagCode =
  RecommendationSourceFlagCodeSchema.enum;
export const ValidationIssueCode = ValidationIssueCodeSchema.enum;
export const DataQualityFlagCode = DataQualityFlagCodeSchema.enum;

export const RETAINED_RECOMMENDATION_FLAG_CODES: ReadonlySet<RecommendationSourceFlagCode> =
  new Set([
    RecommendationSourceFlagCode.PACING_DRIVEN,
    RecommendationSourceFlagCode.AMENDMENT,
    RecommendationSourceFlagCode.STALE_REQUEST,
    RecommendationSourceFlagCode.RELATED_REQUEST,
  ]);

export const PACING_PROJECTION_FLAG_CODES: ReadonlySet<DataQualityFlagCode> =
  new Set([
    DataQualityFlagCode.BUDGET_EXHAUSTS_EARLY,
    DataQualityFlagCode.PROJECTED_UNDERSPEND,
    DataQualityFlagCode.RETARGETING_CAP_HEADROOM,
  ]);

/** Non-recommendation flags attached to a weekly run (orchestrator). */
export const RunFlagCodeSchema = z.enum([
  "EMAIL_EXTRACT_FAILED",
  "PARTIAL_EMAIL_EXTRACT",
  "IO_DB_AUTHORITY_MISMATCH",
]);

export type RunFlagCode = z.infer<typeof RunFlagCodeSchema>;
export const RunFlagCode = RunFlagCodeSchema.enum;