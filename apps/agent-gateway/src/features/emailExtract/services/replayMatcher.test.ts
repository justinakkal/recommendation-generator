import { describe, expect, it } from 'vitest';

import type { EmailExtractInput } from '@recommendation-generator/contracts';
import { extractEmailIntentReplay } from './replayEmailExtract.js';
import {
  findReplayFixture,
  subjectSentAtHash,
} from './replayMatcher.js';

const email01: EmailExtractInput = {
  messageId: '01_2026-11-12',
  from: 'Dana Whitfield <dana.whitfield@harborandpine.com>',
  to: 'Sam Okafor <sam.okafor@miqdigital.com>',
  subject: 'Holiday 26 - moving budget into CTV',
  sentAt: '2026-11-12',
  bodyText: 'Please move $20,000 out of Audio and into CTV',
};

describe('replay fixtures', () => {
  it('matches by messageId', () => {
    expect(findReplayFixture(email01)?.fixtureId).toBe('01_2026-11-12');
  });

  it('matches by subjectSentAtHash when messageId is generic', () => {
    const hash = subjectSentAtHash(email01.subject, email01.sentAt);
    const generic: EmailExtractInput = {
      ...email01,
      messageId: hash,
    };
    expect(findReplayFixture(generic)?.fixtureId).toBe('01_2026-11-12');
  });

  it('returns reallocation candidate for email 01', () => {
    const out = extractEmailIntentReplay(email01);
    expect(out.meta?.mode).toBe('replay');
    expect(out.candidate.intentType).toBe('reallocation');
    expect(out.candidate.amounts[0]?.value).toBe(20000);
  });

  it('extracts availability from email 03', () => {
    const email03: EmailExtractInput = {
      messageId: '03_2026-11-20',
      from: 'Dana Whitfield <dana.whitfield@harborandpine.com>',
      to: 'Sam Okafor <sam.okafor@miqdigital.com>',
      subject: 'Quick one on CTV timing',
      sentAt: '2026-11-20',
      bodyText: "I'm out next week but checking email occasionally",
    };
    const out = extractEmailIntentReplay(email03);
    expect(out.candidate.intentType).toBe('amendment');
    expect(out.availabilityStatements).toHaveLength(1);
    expect(out.availabilityStatements[0]?.statement).toMatch(/out next week/i);
  });
});