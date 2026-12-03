import { describe, expect, it } from "vitest";
import {
  EmailIntentType,
  RecommendationSourceFlagCode,
  ValidationIssueCode,
} from "@recommendation-generator/contracts";
import { WarehouseSqlite } from "../../../reconciliation/warehouse/services/sqlite.js";
import { CampaignRepository } from "../../../reconciliation/warehouse/services/campaign-repository.js";
import { PolicyEngine } from "./policy-engine.js";
import { reconcileHpoDemoWeek } from "../../../../__fixtures__/hpo-week.js";
import { buildRecommendations } from "../../recommendations/services/recommendation-builder.js";
import {
  EMAIL_01_DANA_REALLOC,
  EMAIL_02_JORDAN_REALLOC,
  EMAIL_03_DANA_AMENDMENT,
  PACK_EMAIL_INTENTS,
} from "../../../../__fixtures__/email-intents/email-intents.js";

const AS_OF = "2026-11-22";

describe("PolicyEngine — pack email scenarios", () => {
  const warehouse = new WarehouseSqlite();
  const repo = new CampaignRepository(warehouse);
  const ctx = repo.loadContext("HPO-HOL26")!;
  const { pacing } = reconcileHpoDemoWeek();
  const policy = new PolicyEngine(ctx);

  it("blocks Jordan (unauthorized requester)", () => {
    const result = policy.validateReallocation(
      {
        sourceLine: "L03",
        targetLine: "L04",
        amount: 15_000,
        intentType: EmailIntentType.reallocation,
        senderEmail: EMAIL_02_JORDAN_REALLOC.senderEmail,
        emailId: EMAIL_02_JORDAN_REALLOC.emailId,
        threadEmails: EMAIL_02_JORDAN_REALLOC.toEmails,
        availabilityEmails: PACK_EMAIL_INTENTS,
      },
      pacing,
      AS_OF,
    );
    expect(result.ok).toBe(false);
    expect(
      result.errors.some(
        (e) => e.code === ValidationIssueCode.UNAUTHORIZED_REQUESTER,
      ),
    ).toBe(
      true,
    );
    // L04 $40k + $15k = $55k > $48k cap, even though spend to date is only $19.1k.
    expect(
      result.errors.some((e) => e.code === ValidationIssueCode.RETARGETING_CAP),
    ).toBe(true);
  });

  it("allows up to the $8k retargeting headroom into L04", () => {
    const at = (amount: number) =>
      policy.validateReallocation(
        {
          sourceLine: "L03",
          targetLine: "L04",
          amount,
          intentType: EmailIntentType.reallocation,
          senderEmail: "system@pacing",
        },
        pacing,
        AS_OF,
      );
    expect(
      at(8_000).errors.some((e) => e.code === ValidationIssueCode.RETARGETING_CAP),
    ).toBe(false);
    expect(
      at(8_001).errors.some((e) => e.code === ValidationIssueCode.RETARGETING_CAP),
    ).toBe(true);
  });

  it("treats Dana flight extension as amendment (blocked apply)", () => {
    const result = policy.validateReallocation(
      {
        sourceLine: "L01",
        targetLine: "L01",
        amount: 0,
        intentType: EmailIntentType.amendment,
        senderEmail: EMAIL_03_DANA_AMENDMENT.senderEmail,
        emailId: EMAIL_03_DANA_AMENDMENT.emailId,
        availabilityEmails: PACK_EMAIL_INTENTS,
      },
      pacing,
      AS_OF,
    );
    expect(result.ok).toBe(false);
    expect(result.requiredApproval).toBe("amendment");
    expect(
      result.errors.some(
        (e) => e.code === ValidationIssueCode.AMENDMENT_REQUIRED,
      ),
    ).toBe(
      true,
    );
  });

  it("treats Dana's $20k email as written approval even though she's away next week", () => {
    const result = policy.validateReallocation(
      {
        sourceLine: "L06",
        targetLine: "L01",
        amount: 20_000,
        intentType: EmailIntentType.reallocation,
        senderEmail: EMAIL_01_DANA_REALLOC.senderEmail,
        emailId: EMAIL_01_DANA_REALLOC.emailId,
        threadEmails: [
          EMAIL_01_DANA_REALLOC.senderEmail,
          ...EMAIL_01_DANA_REALLOC.toEmails,
          ...EMAIL_01_DANA_REALLOC.ccEmails,
        ],
        writtenApprovalContactId: ctx.contacts.find(
          (c) => c.email === EMAIL_01_DANA_REALLOC.senderEmail,
        )?.contactId,
        availabilityEmails: PACK_EMAIL_INTENTS,
      },
      pacing,
      AS_OF,
    );
    expect(result.ok).toBe(true);
    expect(result.requiredApproval).toBe("reallocation");
    expect(
      result.warnings.some(
        (w) => w.code === ValidationIssueCode.REALLOCATION_THRESHOLD,
      ),
    ).toBe(true);
    expect(result.approval?.status).toBe("satisfied");
    expect(result.approval?.satisfiedBy?.evidenceRef).toBe("01_2026-11-12");
    // CTV is already behind; the move raises what it has to spend per day.
    expect(
      result.warnings.some(
        (w) => w.code === ValidationIssueCode.TARGET_UNDER_PACING,
      ),
    ).toBe(true);
    // L06 keeps spending ~$477/day; at $20k it runs out around Dec 13.
    expect(
      result.warnings.find((w) => w.code === ValidationIssueCode.SOURCE_RUNS_OUT_EARLY)
        ?.message,
    ).toContain("2026-12-13");
  });

  it("buildRecommendations flags Dana's request as 10 days old", () => {
    const recs = buildRecommendations({
      ctx,
      pacing,
      asOfRunDate: AS_OF,
      emailIntents: PACK_EMAIL_INTENTS,
      includePacingShifts: false,
    });
    const dana = recs.find((r) => r.emailId === "01_2026-11-12");
    expect(dana?.status).toBe("pending");
    expect(
      dana?.flags.some(
        (f) => f.code === RecommendationSourceFlagCode.STALE_REQUEST,
      ),
    ).toBe(true);
    const danaApprover = dana?.approval?.suggestedApprovers.find(
      (a) => a.email === EMAIL_01_DANA_REALLOC.senderEmail,
    );
    expect(danaApprover?.onThread).toBe(true);
  });

  it("pacing shift moves projected underspend into a line that runs out early, avoiding client-requested lines", () => {
    const recs = buildRecommendations({
      ctx,
      pacing,
      asOfRunDate: AS_OF,
      emailIntents: PACK_EMAIL_INTENTS,
    });
    const shifts = recs.filter((r) => r.type === "pacing_shift");
    expect(shifts).toHaveLength(1);
    expect(shifts[0]).toMatchObject({ sourceLine: "L05", targetLine: "L03", amount: 9_000 });
    expect(shifts[0].approval.required).toBe("none");
  });

  it("buildRecommendations yields blocked Jordan and amendment recs", () => {
    const recs = buildRecommendations({
      ctx,
      pacing,
      asOfRunDate: AS_OF,
      emailIntents: PACK_EMAIL_INTENTS,
      includePacingShifts: false,
    });
    const jordan = recs.find((r) => r.emailId === "02_2026-11-18");
    expect(jordan?.status).toBe("blocked");
    // L03 already runs out early; taking $15k makes it worse.
    expect(
      jordan?.flags.some((f) => f.code === ValidationIssueCode.SOURCE_RUNS_OUT_EARLY),
    ).toBe(true);
    const amendment = recs.find((r) => r.emailId === "03_2026-11-20");
    expect(amendment?.type).toBe("informational");
    expect(amendment?.approval.required).toBe("amendment");
    const codes = recs.flatMap((r) => r.flags.map((f) => f.code));
    expect(codes).not.toContain(ValidationIssueCode.SENDER_NOT_AUTHORIZED);
    expect(codes).not.toContain(ValidationIssueCode.INTENT_AMENDMENT);
    expect(codes).not.toContain(ValidationIssueCode.IO_DB_AUTHORITY_MISMATCH);
  });

  it("links Dana's L01 flight extension to her move into L01, and nothing else", () => {
    const recs = buildRecommendations({
      ctx,
      pacing,
      asOfRunDate: AS_OF,
      emailIntents: PACK_EMAIL_INTENTS,
    });
    const related = (emailId?: string, type?: string) =>
      recs
        .find((r) => (emailId ? r.emailId === emailId : r.type === type))
        ?.flags.filter((f) => f.code === RecommendationSourceFlagCode.RELATED_REQUEST) ?? [];
    expect(related("01_2026-11-12")[0]?.message).toContain("03_2026-11-20");
    expect(related("03_2026-11-20")[0]?.message).toContain("01_2026-11-12");
    expect(related("03_2026-11-20")).toHaveLength(1);
    expect(related("02_2026-11-18")).toHaveLength(0);
    expect(related(undefined, "pacing_shift")).toHaveLength(0);
  });

  it("pacing shift out of an underspending line doesn't trip the source check", () => {
    const shift = buildRecommendations({
      ctx,
      pacing,
      asOfRunDate: AS_OF,
      emailIntents: [],
    }).find((r) => r.type === "pacing_shift");
    expect(
      shift?.flags.some((f) => f.code === ValidationIssueCode.SOURCE_RUNS_OUT_EARLY),
    ).toBe(false);
  });

  warehouse.close();
});