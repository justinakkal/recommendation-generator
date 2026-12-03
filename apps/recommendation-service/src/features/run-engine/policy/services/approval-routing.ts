import {
  ApprovalStatus,
  RequiredApprovalLevel as RequiredApprovalLevelValue,
  type ApprovalBlock,
  type ClientContact,
  type EmailIntentCandidate,
  type IoTerms,
} from "@recommendation-generator/contracts";
import type { AccountTeamMember } from "../../../reconciliation/warehouse/services/sqlite.js";
import {
  contactCoversAuthority,
  getEligibleApprovers,
  type RequiredApprovalLevel,
} from "../functions/authority.js";
import {
  isContactUnavailable,
  recommendationActionWindow,
  resolveAvailability,
} from "../functions/availability.js";

export interface ApprovalRoutingInput {
  required: RequiredApprovalLevel;
  terms: IoTerms;
  contacts: ClientContact[];
  accountTeam: AccountTeamMember[];
  asOfRunDate: string;
  threadEmails?: string[];
  writtenApproval?: { contactId: number; evidenceRef: string };
  availabilityEmails?: EmailIntentCandidate[];
}

/**
 * Generic approval routing — no hard-coded contact names.
 */
export function buildApprovalBlock(input: ApprovalRoutingInput): ApprovalBlock {
  const {
    required,
    terms,
    contacts,
    accountTeam,
    asOfRunDate,
    threadEmails = [],
    writtenApproval,
    availabilityEmails = [],
  } = input;

  const threadSet = new Set(threadEmails.map((e) => e.toLowerCase()));
  const eligible = getEligibleApprovers(contacts, terms).filter((c) =>
    contactCoversAuthority(c, required),
  );

  const contactsByName = new Map<string, number>();
  for (const c of contacts) {
    contactsByName.set(c.fullName.toLowerCase(), c.contactId);
    contactsByName.set(c.email.toLowerCase(), c.contactId);
  }
  const availability = resolveAvailability(availabilityEmails, contactsByName);
  const actionWindow = recommendationActionWindow(asOfRunDate);

  if (required === RequiredApprovalLevelValue.none) {
    return {
      required,
      status: ApprovalStatus.not_needed,
      suggestedApprovers: [],
    };
  }

  if (writtenApproval) {
    const author = contacts.find((c) => c.contactId === writtenApproval.contactId);
    if (
      author &&
      eligible.some((e) => e.contactId === author.contactId) &&
      contactCoversAuthority(author, required)
    ) {
      // Prior written approval stands even if the approver is away while it's actioned.
      return {
        required,
        status: ApprovalStatus.satisfied,
        satisfiedBy: writtenApproval,
        suggestedApprovers: rankApprovers(
          eligible,
          threadSet,
          availability,
          actionWindow,
        ),
      };
    }
  }

  const suggested = rankApprovers(eligible, threadSet, availability, actionWindow);
  const anyAvailable = suggested.some((s) => s.available);

  if (suggested.length === 0) {
    return {
      required,
      status: ApprovalStatus.blocked,
      suggestedApprovers: [],
      escalation: buildEscalation(
        accountTeam,
        "No eligible approver named in IO for this authority level",
      ),
    };
  }

  if (!anyAvailable) {
    return {
      required,
      status: ApprovalStatus.blocked,
      suggestedApprovers: suggested,
      escalation: buildEscalation(
        accountTeam,
        "Approval blocked by availability — no eligible approver available",
      ),
    };
  }

  return {
    required,
    status: ApprovalStatus.needs_approval,
    suggestedApprovers: suggested,
  };
}

function rankApprovers(
  eligible: ClientContact[],
  thread: Set<string>,
  availability: ReturnType<typeof resolveAvailability>,
  actionWindow: { from: string; to: string },
) {
  return eligible
    .map((c) => {
      const onThread = thread.has(c.email);
      const unavailable = isContactUnavailable(
        c.contactId,
        availability,
        actionWindow,
      );
      return {
        contactId: c.contactId,
        fullName: c.fullName,
        email: c.email,
        available: !unavailable,
        onThread,
        reason: onThread
          ? unavailable
            ? "On thread but unavailable"
            : "On thread and available"
          : unavailable
            ? "Eligible but not on thread; unavailable"
            : "Eligible but not on thread — needs context",
      };
    })
    .sort((a, b) => {
      if (a.available !== b.available) return a.available ? -1 : 1;
      if (a.onThread !== b.onThread) return a.onThread ? -1 : 1;
      return a.fullName.localeCompare(b.fullName);
    });
}

function buildEscalation(
  team: AccountTeamMember[],
  reason: string,
): ApprovalBlock["escalation"] {
  const primary = team.filter((t) => t.isPrimary);
  const targets = (primary.length ? primary : team).map((t) => ({
    accountTeamId: t.accountTeamId,
    fullName: t.fullName,
    email: t.email,
    teamRole: t.teamRole,
  }));
  return { to: targets, reason };
}