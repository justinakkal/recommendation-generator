import { describe, expect, it } from 'vitest';

import type { EmailExtractInput } from '@recommendation-generator/contracts';
import { redactForLlm } from './redactForLlm.js';

describe('redactForLlm', () => {
  it('redacts email addresses in headers and body', () => {
    const input: EmailExtractInput = {
      messageId: 'x',
      from: 'Dana Whitfield <dana.whitfield@harborandpine.com>',
      to: 'Sam Okafor <sam.okafor@miqdigital.com>',
      subject: 'Test',
      sentAt: '2026-11-12T15:41:07.000Z',
      bodyText: 'Reach me at dana.whitfield@harborandpine.com',
    };
    const out = redactForLlm(input);
    expect(out.from).not.toContain('dana.whitfield@');
    expect(out.to).not.toContain('sam.okafor@');
    expect(out.bodyText).toContain('[redacted-email]');
  });
});