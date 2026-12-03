import {
  ApprovalAuthorityLevel,
  RequiredApprovalLevel as RequiredApprovalLevelValue,
  type ClientContact,
  type IoTerms,
  type RequiredApprovalLevel,
} from "@recommendation-generator/contracts";

export type { RequiredApprovalLevel };

/**
 * IO wins over DB: only contacts named in authorized_contacts are eligible,
 * matched case-insensitively to client_contacts full_name.
 */
export function getEligibleApprovers(
  contacts: ClientContact[],
  terms: IoTerms,
): ClientContact[] {
  const authorized = new Set(
    terms.authorizedContactNames.map((n) => n.toLowerCase()),
  );

  return contacts.filter((c) => {
    if (!authorized.has(c.fullName.toLowerCase())) {
      return false;
    }
    return true;
  });
}

export function contactCoversAuthority(
  contact: ClientContact,
  required: RequiredApprovalLevel,
): boolean {
  if (required === RequiredApprovalLevelValue.amendment) {
    return (
      contact.approvalAuthority ===
      ApprovalAuthorityLevel.reallocation_and_amendment
    );
  }
  if (required === RequiredApprovalLevelValue.reallocation) {
    return (
      contact.approvalAuthority === ApprovalAuthorityLevel.reallocation ||
      contact.approvalAuthority ===
        ApprovalAuthorityLevel.reallocation_and_amendment
    );
  }
  return true;
}

export function flagIoDbAuthorityMismatch(
  contacts: ClientContact[],
  terms: IoTerms,
): Array<{ fullName: string; dbAuthority: string }> {
  const authorized = new Set(
    terms.authorizedContactNames.map((n) => n.toLowerCase()),
  );
  const mismatches: Array<{ fullName: string; dbAuthority: string }> = [];
  for (const c of contacts) {
    if (
      c.approvalAuthority !== ApprovalAuthorityLevel.none &&
      !authorized.has(c.fullName.toLowerCase())
    ) {
      mismatches.push({
        fullName: c.fullName,
        dbAuthority: c.approvalAuthority,
      });
    }
  }
  return mismatches;
}