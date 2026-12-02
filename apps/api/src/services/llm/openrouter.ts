import { LlmError } from '../../lib/errors.js';
import { httpErrorFromResponse, parseJsonLoose } from './http.js';
import { SYSTEM_PROMPT, buildUserPrompt } from './prompt.js';
import type { AnalyzeInput, LlmProvider } from './types.js';

export interface OpenRouterConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
}

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string } }>;
}

/**
 * OpenRouter provider (OpenAI-compatible chat completions).
 * `response_format` is attempted first and transparently dropped for the
 * free models that reject it.
 */
export function createOpenRouterProvider(config: OpenRouterConfig): LlmProvider {
  const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;

  async function request(
    input: AnalyzeInput,
    signal: AbortSignal,
    useJsonMode: boolean,
  ): Promise<Response> {
    return fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${config.apiKey}`,
        'HTTP-Referer': 'https://github.com/ats-ai-fullstack',
        'X-Title': 'ATS AI Fullstack',
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.2,
        max_tokens: 2048,
        ...(useJsonMode ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildUserPrompt(input) },
        ],
      }),
      signal,
    });
  }

  return {
    name: `openrouter/${config.model}`,
    async generate(input: AnalyzeInput, signal: AbortSignal): Promise<unknown> {
      let res = await request(input, signal, true);

      // Some `:free` models do not support response_format -> retry without it.
      if (res.status === 400) {
        const body = await res.text();
        if (/response_format/i.test(body)) {
          res = await request(input, signal, false);
        } else {
          throw new LlmError(`OpenRouter menolak permintaan: ${body.slice(0, 300)}`, {
            retryable: false,
            code: 'provider_rejected',
          });
        }
      }

      if (!res.ok) throw await httpErrorFromResponse(res, 'OpenRouter');

      const json = (await res.json()) as ChatCompletionResponse;
      const text = json.choices?.[0]?.message?.content?.trim() ?? '';
      if (!text) {
        throw new LlmError('Respons OpenRouter kosong', { retryable: true, code: 'empty_response' });
      }

      return parseJsonLoose(text);
    },
  };
}
