import {
  BedrockRuntimeClient,
  ConverseCommand,
} from '@aws-sdk/client-bedrock-runtime';

import type {
  EmailExtractInput,
  EmailExtractOutput,
} from '@recommendation-generator/contracts';
import { redactForLlm } from '../../../common/governance/redactForLlm.js';
import {
  bedrockModelId,
  bedrockRegion,
  isBedrockConfigured,
} from '../../../common/services/bedrockConfig.js';
import {
  EXTRACT_SYSTEM_PROMPT,
  buildUserPrompt,
} from '../../../prompts/emailExtract/prompt.js';
import { parseExtractModelJson } from '../../../common/utils/parseModelJson.js';

export class BedrockNotConfiguredError extends Error {
  constructor() {
    super(
      'Bedrock extract requested but AWS is not configured (set AWS_REGION and credentials)',
    );
    this.name = 'BedrockNotConfiguredError';
  }
}

export interface BedrockExtractOptions {
  client?: BedrockRuntimeClient;
  modelId?: string;
  region?: string;
}

export async function extractEmailIntentBedrock(
  input: EmailExtractInput,
  options: BedrockExtractOptions = {},
): Promise<EmailExtractOutput> {
  if (!options.client && !isBedrockConfigured()) {
    throw new BedrockNotConfiguredError();
  }

  const region = options.region ?? bedrockRegion();
  const modelId = options.modelId ?? bedrockModelId();
  const client =
    options.client ?? new BedrockRuntimeClient({ region });
  const redacted = redactForLlm(input);

  const response = await client.send(
    new ConverseCommand({
      modelId,
      system: [{ text: EXTRACT_SYSTEM_PROMPT }],
      messages: [
        {
          role: 'user',
          content: [{ text: buildUserPrompt(redacted) }],
        },
      ],
      inferenceConfig: {
        maxTokens: 2048,
        temperature: 0.1,
      },
    }),
  );

  const parts = response.output?.message?.content ?? [];
  const text = parts
    .map((p) => ('text' in p && p.text ? p.text : ''))
  .join('')
    .trim();

  if (!text) {
    throw new Error('Empty response from Bedrock');
  }

  const parsed = parseExtractModelJson(text);
  return {
    ...parsed,
    meta: { mode: 'bedrock', modelId },
  };
}