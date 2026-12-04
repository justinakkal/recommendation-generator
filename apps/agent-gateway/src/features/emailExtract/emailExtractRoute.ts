import { EmailExtractInputSchema } from '@recommendation-generator/contracts';
import { resolveExtractMode } from '../../common/services/bedrockConfig.js';
import { extractEmailIntent } from './services/extractEmailIntent.js';
import { ReplayFixtureNotFoundError } from './services/replayEmailExtract.js';
import { Hono } from 'hono';
import { logInfo, logWarn } from '@recommendation-generator/logging';

export const extractEmailRoute = new Hono();

extractEmailRoute.post('/extract/email', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const parsed = EmailExtractInputSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      400,
    );
  }

  const mode = resolveExtractMode();

  const messageId = parsed.data.messageId;

  try {
    const result = await extractEmailIntent(parsed.data, { mode });
    logInfo('extract', 'ok', {
      mode,
      messageId,
      intentType: result.candidate.intentType,
    });
    return c.json(result);
  } catch (err) {
    if (err instanceof ReplayFixtureNotFoundError) {
      logWarn('extract', 'replay fixture missing', err, { mode, messageId });
      return c.json(
        {
          error: err.message,
          hint: 'Use a pack messageId (01_2026-11-12) or matching subject/sentAt in replay mode',
          mode,
        },
        404,
      );
    }
    throw err;
  }
});