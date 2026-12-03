import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ExtractAvailabilityStatementSchema,
  ExtractedEmailIntentSchema,
  type EmailExtractInput,
  type ExtractAvailabilityStatement,
  type ExtractedEmailIntent,
} from '@recommendation-generator/contracts';

const moduleDir = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = join(
  moduleDir,
  '../../../__fixtures__/replay/hpo-hol26-emails',
);

export interface ReplayFixtureFile {
  match: {
    messageIds?: string[];
    subject?: string;
    sentAt?: string;
    subjectSentAtHash?: string;
  };
  candidate: ExtractedEmailIntent;
  availabilityStatements: ExtractAvailabilityStatement[];
}

export function normalizeSubject(subject: string): string {
  return subject.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function normalizeSentAt(sentAt: string): string {
  const d = new Date(sentAt);
  if (Number.isNaN(d.getTime())) {
    return sentAt.trim();
  }
  return d.toISOString();
}

/** Stable hash for matching replay fixtures when messageId is absent. */
export function subjectSentAtHash(subject: string, sentAt: string): string {
  const payload = `${normalizeSubject(subject)}|${normalizeSentAt(sentAt)}`;
  return createHash('sha256').update(payload).digest('hex').slice(0, 16);
}

function loadFixtureFiles(): Map<string, ReplayFixtureFile> {
  const byId = new Map<string, ReplayFixtureFile>();
  let entries: string[];
  try {
    entries = readdirSync(FIXTURES_DIR).filter((f) => f.endsWith('.json'));
  } catch {
    return byId;
  }

  for (const file of entries) {
    const id = basename(file, '.json');
    const raw = JSON.parse(
      readFileSync(join(FIXTURES_DIR, file), 'utf8'),
    ) as ReplayFixtureFile;
    raw.candidate = ExtractedEmailIntentSchema.parse(raw.candidate);
    raw.availabilityStatements = raw.availabilityStatements.map((a) =>
      ExtractAvailabilityStatementSchema.parse(a),
    );
    byId.set(id, raw);
  }
  return byId;
}

let cachedFixtures: Map<string, ReplayFixtureFile> | undefined;

function fixtures(): Map<string, ReplayFixtureFile> {
  if (!cachedFixtures) {
    cachedFixtures = loadFixtureFiles();
  }
  return cachedFixtures;
}

export function findReplayFixture(
  input: EmailExtractInput,
): { fixtureId: string; fixture: ReplayFixtureFile } | undefined {
  const hash = subjectSentAtHash(input.subject, input.sentAt);
  const normalizedId = basename(input.messageId, '.json');

  for (const [fixtureId, fixture] of fixtures()) {
    const ids = new Set([
      fixtureId,
      ...(fixture.match.messageIds ?? []),
    ]);
    if (ids.has(input.messageId) || ids.has(normalizedId)) {
      return { fixtureId, fixture };
    }
    if (
      fixture.match.subjectSentAtHash &&
      (fixture.match.subjectSentAtHash === hash ||
        fixture.match.subjectSentAtHash === input.messageId)
    ) {
      return { fixtureId, fixture };
    }
    if (
      fixture.match.subject &&
      fixture.match.sentAt &&
      normalizeSubject(fixture.match.subject) ===
        normalizeSubject(input.subject) &&
      normalizeSentAt(fixture.match.sentAt) === normalizeSentAt(input.sentAt)
    ) {
      return { fixtureId, fixture };
    }
  }
  return undefined;
}

/** Test hook to reload fixtures after filesystem changes. */
export function clearReplayFixtureCache(): void {
  cachedFixtures = undefined;
}