import { describe, expect, it } from "vitest";
import type { ApprovalBlock } from "@recommendation-generator/contracts";
import { approvalSummaryLines } from "./approvalText";

describe("approvalSummaryLines", () => {
  it("includes satisfied-by and approver thread lines", () => {
    const approval: ApprovalBlock = {
      required: "reallocation",
      status: "satisfied",
      satisfiedBy: { contactId: 1, evidenceRef: "01_2026-11-12" },
      suggestedApprovers: [
        {
          contactId: 1,
          fullName: "Dana Whitfield",
          email: "dana.whitfield@harborandpine.com",
          available: false,
          onThread: true,
          reason: "On thread but unavailable",
        },
      ],
    };

    const lines = approvalSummaryLines(approval);
    expect(lines.some((l) => l.includes("Written approval on file from Dana"))).toBe(
      true,
    );
    expect(lines.some((l) => l.includes("on thread"))).toBe(true);
  });
});