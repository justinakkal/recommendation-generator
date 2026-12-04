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
import { logWarn } from '@recommendation-generator/logging';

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
        logWarn('extract', 'bedrock failed, using replay', err, {
          messageId: input.messageId,
        });
        return extractEmailIntentReplay(input);
      }
      throw err;
    }
  }
  return extractEmailIntentReplay(input);
}