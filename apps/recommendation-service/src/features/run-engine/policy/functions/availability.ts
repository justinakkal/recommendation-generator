import type { ContactAvailability, EmailIntentCandidate } from "@recommendation-generator/contracts";

/** Action window: Monday after weekly run Sunday through following Sunday. */
export function recommendationActionWindow(asOfRunDate: string): {
  from: string;
  to: string;
} {
  const run = parseIso(asOfRunDate);
  const day = run.getUTCDay();
  const daysToMonday = day === 0 ? 1 : (8 - day) % 7 || 7;
  const monday = new Date(run);
  monday.setUTCDate(run.getUTCDate() + daysToMonday);
  const end = new Date(monday);
  end.setUTCDate(monday.getUTCDate() + 6);
  return {
    from: toIso(monday),
    to: toIso(end),
  };
}

/**
 * Resolves relative availability phrases from agent candidates (deterministic).
 */
export function resolveAvailability(
  candidates: EmailIntentCandidate[],
  contactsByName: Map<string, number>,
): ContactAvailability[] {
  const out: ContactAvailability[] = [];
  for (const email of candidates) {
    for (const stmt of email.availabilityStatements) {
      const range = parseAvailabilityStatement(stmt.statement, email.sentDate);
      if (!range) continue;
      const contactId = resolveContactId(stmt.contact, contactsByName);
      if (contactId === undefined) continue;
      out.push({
        contactId,
        from: range.from,
        to: range.to,
        source: "email",
        evidenceRef: `${email.emailId}:${stmt.evidenceSpan}`,
      });
    }
  }
  return out;
}

function parseAvailabilityStatement(
  statement: string,
  sentDate: string,
): { from: string; to: string } | null {
  const lower = statement.toLowerCase();
  if (lower.includes("out next week")) {
    const sent = parseIso(sentDate);
    const dow = sent.getUTCDay();
    const daysToNextMonday = dow === 0 ? 1 : 8 - dow;
    const monday = new Date(sent);
    monday.setUTCDate(sent.getUTCDate() + daysToNextMonday);
    const friday = new Date(monday);
    friday.setUTCDate(monday.getUTCDate() + 4);
    return { from: toIso(monday), to: toIso(friday) };
  }
  if (lower.includes("on leave until")) {
    const m = statement.match(/until\s+([A-Za-z]+\s+\d+)/i);
    if (m) {
      const d = new Date(`${m[1]}, ${sentDate.slice(0, 4)}T12:00:00Z`);
      if (!Number.isNaN(d.getTime())) {
        return { from: sentDate, to: toIso(d) };
      }
    }
  }
  return null;
}

export function isContactUnavailable(
  contactId: number,
  availability: ContactAvailability[],
  actionWindow: { from: string; to: string },
): boolean {
  return availability.some(
    (a) =>
      a.contactId === contactId &&
      rangesOverlap(a.from, a.to, actionWindow.from, actionWindow.to),
  );
}

function rangesOverlap(aFrom: string, aTo: string, bFrom: string, bTo: string): boolean {
  return aFrom <= bTo && bFrom <= aTo;
}

function resolveContactId(
  name: string,
  contactsByName: Map<string, number>,
): number | undefined {
  const key = name.toLowerCase().trim();
  const direct = contactsByName.get(key);
  if (direct !== undefined) return direct;
  for (const [k, id] of contactsByName) {
    if (k.startsWith(key) || key.startsWith(k)) return id;
  }
  return undefined;
}

function parseIso(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`);
}

function toIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}