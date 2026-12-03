import { z } from "zod";
import {
  DataQualityFlagCodeSchema,
  RecommendationFlagCodeSchema,
  RunFlagCodeSchema,
  ValidationIssueCodeSchema,
} from "./codes.js";

export * from "./codes.js";

/** ISO date (YYYY-MM-DD). */
export const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const ApprovalAuthorityLevelSchema = z.enum([
  "none",
  "reallocation",
  "reallocation_and_amendment",
]);

export const RequiredApprovalLevelSchema = z.enum([
  "none",
  "reallocation",
  "amendment",
]);

export type RequiredApprovalLevel = z.infer<typeof RequiredApprovalLevelSchema>;

export const ApprovalStatusSchema = z.enum([
  "not_needed",
  "satisfied",
  "needs_approval",
  "blocked",
]);

export const ApprovalStatus = ApprovalStatusSchema.enum;

export const RequiredApprovalLevel = RequiredApprovalLevelSchema.enum;

export const ApprovalAuthorityLevel = ApprovalAuthorityLevelSchema.enum;

export const ValidationIssueSeveritySchema = z.enum(["error", "warning"]);

export const ValidationIssueSeverity = ValidationIssueSeveritySchema.enum;

/** Severity on recommendation / run flags (includes informational). */
export const FlagSeveritySchema = z.enum(["info", "warning", "error"]);

export const FlagSeverity = FlagSeveritySchema.enum;

export const SuggestedApproverSchema = z.object({
  contactId: z.number(),
  fullName: z.string(),
  email: z.string().email(),
  available: z.boolean(),
  onThread: z.boolean(),
  reason: z.string(),
});

export const ApprovalSatisfiedBySchema = z.object({
  contactId: z.number(),
  evidenceRef: z.string(),
});

export const ApprovalEscalationSchema = z.object({
  to: z.array(
    z.object({
      accountTeamId: z.number(),
      fullName: z.string(),
      email: z.string().email(),
      teamRole: z.string(),
    }),
  ),
  reason: z.string(),
});

export const ApprovalBlockSchema = z.object({
  required: RequiredApprovalLevelSchema,
  status: ApprovalStatusSchema,
  satisfiedBy: ApprovalSatisfiedBySchema.optional(),
  suggestedApprovers: z.array(SuggestedApproverSchema),
  escalation: ApprovalEscalationSchema.optional(),
});

export const CampaignSummarySchema = z.object({
  campaignId: z.number(),
  campaignCode: z.string(),
  campaignName: z.string(),
  ioNumber: z.string(),
  flightStart: IsoDateSchema,
  flightEnd: IsoDateSchema,
  totalNetBudget: z.number(),
  currency: z.string(),
});

export const IoLineItemSchema = z.object({
  lineItemId: z.number(),
  campaignId: z.number(),
  ioLineCode: z.string(),
  placementName: z.string(),
  channel: z.string(),
  platform: z.string(),
  netBudget: z.number(),
  flightStart: IsoDateSchema,
  flightEnd: IsoDateSchema,
});

export const IoTermsSchema = z.object({
  pacingTolerance: z.number(),
  maxUnapprovedReallocation: z.number(),
  authorizedContactNames: z.array(z.string()),
  retargetingCap: z.number().optional(),
});

export const ClientContactSchema = z.object({
  contactId: z.number(),
  fullName: z.string(),
  email: z.string().email(),
  approvalAuthority: ApprovalAuthorityLevelSchema,
  campaignId: z.number().nullable(),
  isActive: z.boolean(),
});

export const IngestionJobStatusSchema = z.enum([
  "ready",
  "missing_inputs",
  "partial",
  "failed",
]);

export const RunManifestInputsSchema = z.object({
  tradeDeskCsv: z.string().optional(),
  metaCsv: z.string().optional(),
  audioCsv: z.string().optional(),
  emailGlob: z.string().optional(),
});

export const IngestionJobSchema = z.object({
  id: z.string(),
  campaignCode: z.string(),
  asOfDate: IsoDateSchema,
  inputs: RunManifestInputsSchema,
  warehouseDb: z.string(),
  status: IngestionJobStatusSchema,
  missing: z.array(z.string()).optional(),
});

export const PacingStatusSchema = z.enum([
  "behind",
  "on_track",
  "ahead",
]);

export const PacingStatus = PacingStatusSchema.enum;

export const DataQualityFlagSchema = z.object({
  code: DataQualityFlagCodeSchema,
  message: z.string(),
  amount: z.number().optional(),
  entityName: z.string().optional(),
});

export const PacingRowSchema = z.object({
  ioLineCode: z.string(),
  channel: z.string(),
  netBudget: z.number(),
  spendToDate: z.number(),
  expectedSpend: z.number(),
  variancePct: z.number(),
  impressions: z.number().optional(),
  status: PacingStatusSchema,
  spendAsOfDate: IsoDateSchema,
  flags: z.array(DataQualityFlagSchema),
});

export const AvailabilityStatementSchema = z.object({
  contact: z.string(),
  statement: z.string(),
  evidenceSpan: z.string(),
});

export const EmailIntentTypeSchema = z.enum([
  "reallocation",
  "amendment",
  "informational",
  "unknown",
]);

export const EmailIntentType = EmailIntentTypeSchema.enum;

export const EmailIntentAmountSchema = z.object({
  amount: z.number(),
  currency: z.string().default("USD"),
  rawText: z.string().optional(),
});

export const EmailIntentCandidateSchema = z.object({
  emailId: z.string(),
  intentType: EmailIntentTypeSchema,
  sourceLine: z.string().optional(),
  targetLine: z.string().optional(),
  amounts: z.array(EmailIntentAmountSchema),
  channels: z.array(z.string()),
  evidenceSpans: z.array(z.string()),
  confidence: z.number().min(0).max(1),
  summary: z.string(),
  availabilityStatements: z.array(AvailabilityStatementSchema).default([]),
  senderEmail: z.string().email(),
  senderName: z.string(),
  sentDate: IsoDateSchema,
  toEmails: z.array(z.string().email()),
  ccEmails: z.array(z.string().email()).default([]),
  subject: z.string(),
});

export const EvidenceRefSchema = z.object({
  source: z.string(),
  detail: z.string(),
  amount: z.number().optional(),
});

export const RecommendationTypeSchema = z.enum([
  "reallocation",
  "informational",
  "blocked",
  "pacing_shift",
]);

export const RecommendationType = RecommendationTypeSchema.enum;

export const RecommendationStatusSchema = z.enum([
  "pending",
  "approved",
  "edited",
  "rejected",
  "executed",
  "blocked",
]);

export const RecommendationStatus = RecommendationStatusSchema.enum;

export const RecommendationFlagSchema = z.object({
  code: RecommendationFlagCodeSchema,
  severity: FlagSeveritySchema,
  message: z.string(),
});

export const RecommendationSchema = z.object({
  id: z.string(),
  type: RecommendationTypeSchema,
  sourceLine: z.string().optional(),
  targetLine: z.string().optional(),
  amount: z.number().optional(),
  status: RecommendationStatusSchema,
  flags: z.array(RecommendationFlagSchema),
  evidence: z.array(EvidenceRefSchema),
  approval: ApprovalBlockSchema,
  narrativeDraft: z.string().optional(),
  emailId: z.string().optional(),
  appliedAt: IsoDateSchema.optional(),
  appliedBy: z.string().optional(),
});

export const ValidationIssueSchema = z.object({
  code: ValidationIssueCodeSchema,
  message: z.string(),
  severity: ValidationIssueSeveritySchema,
});

export const ValidateEmailIntentResultSchema = z.object({
  ok: z.boolean(),
  errors: z.array(ValidationIssueSchema),
  warnings: z.array(ValidationIssueSchema),
  resolvedIntent: EmailIntentCandidateSchema.partial().optional(),
});

export const ValidateReallocationResultSchema = z.object({
  ok: z.boolean(),
  errors: z.array(ValidationIssueSchema),
  warnings: z.array(ValidationIssueSchema),
  requiredApproval: RequiredApprovalLevelSchema,
  approval: ApprovalBlockSchema.optional(),
});

export const ContactAvailabilitySchema = z.object({
  contactId: z.number(),
  from: IsoDateSchema,
  to: IsoDateSchema,
  source: z.enum(["email", "auto_reply", "manual"]),
  evidenceRef: z.string(),
});

export const WeeklyRunLedgerLineSchema = z.object({
  ioLineCode: z.string(),
  workingBudget: z.number(),
});

export const AuditEventSchema = z.object({
  id: z.string(),
  recommendationId: z.string(),
  action: z.string(),
  timestamp: z.string(),
  appliedBy: z.string(),
  before: z.record(z.string(), z.number()),
  after: z.record(z.string(), z.number()),
  evidenceIds: z.array(z.string()),
  idempotencyKey: z.string(),
});

export const ApplyApprovedInputSchema = z.object({
  runId: z.string(),
  campaignId: z.number(),
  recommendations: z.array(RecommendationSchema),
  appliedBy: z.string(),
});

export const ApplyApprovedResultSchema = z.object({
  ok: z.boolean(),
  ledger: z.array(WeeklyRunLedgerLineSchema),
  auditEvents: z.array(AuditEventSchema),
  errors: z.array(ValidationIssueSchema),
});

export type CampaignSummary = z.infer<typeof CampaignSummarySchema>;
export type IoLineItem = z.infer<typeof IoLineItemSchema>;
export type IoTerms = z.infer<typeof IoTermsSchema>;
export type ClientContact = z.infer<typeof ClientContactSchema>;
export type IngestionJob = z.infer<typeof IngestionJobSchema>;
export type PacingRow = z.infer<typeof PacingRowSchema>;
export type EmailIntentCandidate = z.infer<typeof EmailIntentCandidateSchema>;
export type Recommendation = z.infer<typeof RecommendationSchema>;
export type ApprovalBlock = z.infer<typeof ApprovalBlockSchema>;
export type ValidateEmailIntentResult = z.infer<
  typeof ValidateEmailIntentResultSchema
>;
export type ValidateReallocationResult = z.infer<
  typeof ValidateReallocationResultSchema
>;
export type ApplyApprovedInput = z.infer<typeof ApplyApprovedInputSchema>;
export type ApplyApprovedResult = z.infer<typeof ApplyApprovedResultSchema>;
export type ValidationIssue = z.infer<typeof ValidationIssueSchema>;
export type DataQualityFlag = z.infer<typeof DataQualityFlagSchema>;
export type PacingStatus = z.infer<typeof PacingStatusSchema>;
export type ContactAvailability = z.infer<typeof ContactAvailabilitySchema>;
export type WeeklyRunLedgerLine = z.infer<typeof WeeklyRunLedgerLineSchema>;

/** --- Agent gateway extract (pre-validation; nested response) --- */

export const EvidenceSpanSchema = z.object({
  text: z.string(),
  start: z.number().int().nonnegative().optional(),
  end: z.number().int().nonnegative().optional(),
});

export const AmountCandidateSchema = z.object({
  value: z.number(),
  currency: z.string().default("USD"),
  rawText: z.string().optional(),
  role: z
    .enum(["source", "target", "total", "unspecified"])
    .optional()
    .default("unspecified"),
});

export const ExtractAvailabilityStatementSchema = z.object({
  contact: z.string(),
  statement: z.string(),
  evidenceSpan: EvidenceSpanSchema,
});

export const ExtractedEmailIntentSchema = z.object({
  intentType: EmailIntentTypeSchema,
  amounts: z.array(AmountCandidateSchema),
  channels: z.array(z.string()),
  evidenceSpans: z.array(EvidenceSpanSchema),
  confidence: z.number().min(0).max(1),
  summary: z.string(),
});

export const EmailExtractInputSchema = z.object({
  messageId: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  subject: z.string(),
  sentAt: z.string().min(1),
  bodyText: z.string(),
});

export const EmailExtractOutputSchema = z.object({
  candidate: ExtractedEmailIntentSchema,
  availabilityStatements: z.array(ExtractAvailabilityStatementSchema),
  meta: z
    .object({
      mode: z.enum(["replay", "bedrock"]),
      fixtureId: z.string().optional(),
      modelId: z.string().optional(),
    })
    .optional(),
});

export type ExtractedEmailIntent = z.infer<typeof ExtractedEmailIntentSchema>;
export type EmailExtractInput = z.infer<typeof EmailExtractInputSchema>;
export type EmailExtractOutput = z.infer<typeof EmailExtractOutputSchema>;
export type AmountCandidate = z.infer<typeof AmountCandidateSchema>;
export type ExtractAvailabilityStatement = z.infer<
  typeof ExtractAvailabilityStatementSchema
>;
export type EvidenceSpan = z.infer<typeof EvidenceSpanSchema>;

/** --- API / run-store contracts (apps layer) --- */

export const CampaignIngestionStatusSchema = z.enum([
  "ready",
  "missing_inputs",
  "partial",
  "failed",
]);

export const CampaignIngestionStatus = CampaignIngestionStatusSchema.enum;

export const CampaignListItemSchema = z.object({
  campaignId: z.number(),
  campaignCode: z.string(),
  campaignName: z.string(),
  ioNumber: z.string(),
  ingestionStatus: CampaignIngestionStatusSchema,
  weekEnding: IsoDateSchema.optional(),
});

export const RunManifestInputsRecordSchema = z.object({
  tradeDeskCsv: z.string().optional(),
  metaCsv: z.string().optional(),
  audioCsv: z.string().optional(),
  emailGlob: z.string().optional(),
});

export const RunManifestSchema = z.object({
  campaignCode: z.string(),
  asOfDate: IsoDateSchema,
  inputs: RunManifestInputsRecordSchema,
  warehouseDb: z.string().optional(),
});

export const WeeklyRunStatusSchema = z.enum([
  "draft",
  "in_review",
  "applied",
]);

export const WeeklyRunStatus = WeeklyRunStatusSchema.enum;

export type WeeklyRunStatus = z.infer<typeof WeeklyRunStatusSchema>;

export const RunFlagSchema = z.object({
  code: RunFlagCodeSchema,
  severity: FlagSeveritySchema,
  message: z.string(),
});

export const WeeklyRunDetailSchema = z.object({
  runId: z.string(),
  campaignCode: z.string(),
  asOfDate: IsoDateSchema,
  status: WeeklyRunStatusSchema,
  pacing: z.array(PacingRowSchema),
  recommendations: z.array(RecommendationSchema),
  ledger: z.array(WeeklyRunLedgerLineSchema).optional(),
  runFlags: z.array(RunFlagSchema).optional(),
  emailIntents: z.array(EmailIntentCandidateSchema).optional(),
});

/** Persisted weekly run (service run-store). */
export const StoredWeeklyRunSchema = z.object({
  runId: z.string(),
  campaignId: z.number(),
  campaignCode: z.string(),
  asOfDate: IsoDateSchema,
  status: WeeklyRunStatusSchema,
  pacing: z.array(PacingRowSchema),
  recommendations: z.array(RecommendationSchema),
  ledger: z.array(WeeklyRunLedgerLineSchema),
  runFlags: z.array(RunFlagSchema).optional(),
  emailIntents: z.array(EmailIntentCandidateSchema).optional(),
});

export const RunCatalogSliceSchema = z.object({
  seedVersion: z.string().optional(),
  seededAt: z.string().optional(),
  campaignCount: z.number().optional(),
  readyJobCount: z.number().optional(),
  ingestionJobsByCode: z.record(IngestionJobSchema),
});

/** Legacy on-disk layout (`service-runs.json`); runtime uses `run-catalog.json` + per-run files. */
export const RunStoreFileSchema = z.object({
  catalog: RunCatalogSliceSchema,
  runs: z.record(StoredWeeklyRunSchema),
});

export const DeliveryPlatformSchema = z.enum(["trade_desk", "meta", "audio"]);

export const DeliveryPlatform = DeliveryPlatformSchema.enum;

export type DeliveryPlatform = z.infer<typeof DeliveryPlatformSchema>;

export const ValidationResultSchema = z.object({
  ok: z.boolean(),
  errors: z.array(ValidationIssueSchema),
  warnings: z.array(ValidationIssueSchema),
  resolvedIntent: EmailIntentCandidateSchema.partial().optional(),
  requiredApproval: RequiredApprovalLevelSchema.optional(),
  approval: ApprovalBlockSchema.optional(),
});

export const PatchRecommendationBodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("reject") }),
  z.object({
    action: z.literal("edit"),
    amount: z.number().positive().optional(),
    sourceLine: z.string().optional(),
    targetLine: z.string().optional(),
  }),
]);

export const CreateRunBodySchema = z.object({
  asOfDate: IsoDateSchema,
});

export const SeedHealthSchema = z.object({
  seedVersion: z.string().optional(),
  campaignCount: z.number(),
  readyJobCount: z.number(),
});

export type CampaignIngestionStatus = z.infer<
  typeof CampaignIngestionStatusSchema
>;
export type CampaignListItem = z.infer<typeof CampaignListItemSchema>;
export type RunManifest = z.infer<typeof RunManifestSchema>;
export type WeeklyRunDetail = z.infer<typeof WeeklyRunDetailSchema>;
export type RunFlag = z.infer<typeof RunFlagSchema>;
export type StoredWeeklyRun = z.infer<typeof StoredWeeklyRunSchema>;
export type RunCatalogSlice = z.infer<typeof RunCatalogSliceSchema>;
export type ValidationResult = z.infer<typeof ValidationResultSchema>;
export type PatchRecommendationBody = z.infer<
  typeof PatchRecommendationBodySchema
>;
export type SeedHealth = z.infer<typeof SeedHealthSchema>;