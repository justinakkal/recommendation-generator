import type {
  EmailExtractInput,
  EmailExtractOutput,
} from '@recommendation-generator/contracts';
import {
  resolveExtractMode,
  shouldUseBedrock,
  type ExtractMode,
} from '../../../common/services/bedrockConfig.js';
import { extractEmailIntentBedrock } from './bedrockEmailExtract.js';
import { extractEmailIntentReplay } from './replayEmailExtract.js';

export interface ExtractEmailIntentOptions {
  mode?: ExtractMode;
}

/**
 * Gateway-facing extract: replay by default; Bedrock when configured and mode allows.
 */
export async function extractEmailIntent(
  input: EmailExtractInput,
  options: ExtractEmailIntentOptions = {},
): Promise<EmailExtractOutput> {
  const mode = options.mode ?? resolveExtractMode();
  if (shouldUseBedrock(mode)) {
    try {
      return await extractEmailIntentBedrock(input);
    } catch (err) {
      if (mode === 'auto') {
        return extractEmailIntentReplay(input);
      }
      throw err;
    }
  }
  return extractEmailIntentReplay(input);
}