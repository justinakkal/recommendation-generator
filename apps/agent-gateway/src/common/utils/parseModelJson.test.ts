import { describe, expect, it } from 'vitest';

import { parseExtractModelJson } from './parseModelJson.js';

describe('parseExtractModelJson', () => {
  it('parses wrapped candidate shape', () => {
    const raw = JSON.stringify({
      candidate: {
        intentType: 'reallocation',
        amounts: [{ value: 1000, currency: 'USD' }],
        channels: ['CTV'],
        evidenceSpans: [{ text: 'move budget' }],
        confidence: 0.8,
        summary: 'Shift budget',
      },
      availabilityStatements: [],
    });
    const out = parseExtractModelJson(raw);
    expect(out.candidate.summary).toBe('Shift budget');
  });

  it('parses Bedrock-style fenced JSON with candidates[]', () => {
    const raw = `\`\`\`json
{
  "candidates": [
    {
      "intentType": "reallocation",
      "amounts": [
        {
          "value": 20000,
          "currency": "USD",
          "rawText": "$20,000",
          "role": "amount to reallocate"
        }
      ],
      "channels": ["Audio", "CTV"],
      "evidenceSpans": [{ "text": "move $20,000" }],
      "confidence": 0.95,
      "summary": "Audio to CTV"
    }
  ]
}
\`\`\``;
    const out = parseExtractModelJson(raw);
    expect(out.candidate.intentType).toBe('reallocation');
    expect(out.candidate.amounts[0]?.value).toBe(20_000);
    expect(out.availabilityStatements).toEqual([]);
  });

  it('coerces string evidenceSpan on availability statements', () => {
    const raw = JSON.stringify({
      candidate: {
        intentType: 'amendment',
        amounts: [],
        channels: ['CTV'],
        evidenceSpans: [{ text: 'extend through Jan 3' }],
        confidence: 0.9,
        summary: 'Extend CTV flight',
      },
      availabilityStatements: [
        {
          contact: 'Dana',
          statement: 'out next week',
          evidenceSpan: "I'm out next week",
        },
      ],
    });
    const out = parseExtractModelJson(raw);
    expect(out.candidate.intentType).toBe('amendment');
    expect(out.availabilityStatements[0]?.evidenceSpan.text).toBe(
      "I'm out next week",
    );
  });
});