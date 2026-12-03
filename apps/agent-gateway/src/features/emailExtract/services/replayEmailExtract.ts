import type {
  EmailExtractInput,
  EmailExtractOutput,
} from '@recommendation-generator/contracts';
import { findReplayFixture } from './replayMatcher.js';

export class ReplayFixtureNotFoundError extends Error {
  constructor(messageId: string) {
    super(`No replay fixture matched messageId="${messageId}"`);
    this.name = 'ReplayFixtureNotFoundError';
  }
}

/**
 * Returns canned agent output for pack emails (default reviewer path).
 */
export function extractEmailIntentReplay(
  input: EmailExtractInput,
): EmailExtractOutput {
  const hit = findReplayFixture(input);
  if (!hit) {
    throw new ReplayFixtureNotFoundError(input.messageId);
  }

  return {
    candidate: hit.fixture.candidate,
    availabilityStatements: hit.fixture.availabilityStatements,
    meta: { mode: 'replay', fixtureId: hit.fixtureId },
  };
}