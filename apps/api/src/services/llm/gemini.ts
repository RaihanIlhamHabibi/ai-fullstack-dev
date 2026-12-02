import { LlmError } from '../../lib/errors.js';
import { httpErrorFromResponse, parseJsonLoose } from './http.js';
import { SYSTEM_PROMPT, buildUserPrompt, geminiResponseSchema } from './prompt.js';
import type { AnalyzeInput, LlmProvider } from './types.js';

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

interface GeminiResponse {
  promptFeedback?: { blockReason?: string };
  candidates?: Array<{
    finishReason?: string;
    content?: { parts?: Array<{ text?: string }> };
  }>;
}

/** Google AI Studio (Gemini) provider using native structured output (JSON schema). */
export function createGeminiProvider(config: GeminiConfig): LlmProvider {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    config.model,
  )}:generateContent`;

  return {
    name: `gemini/${config.model}`,
    async generate(input: AnalyzeInput, signal: AbortSignal): Promise<unknown> {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          // Header (not query string) so the key never lands in URLs/logs.
          'x-goog-api-key': config.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: buildUserPrompt(input) }] }],
          generationConfig: {
            temperature: 0.2,
            topP: 0.9,
            maxOutputTokens: 2048,
            responseMimeType: 'application/json',
            responseSchema: geminiResponseSchema(),
          },
        }),
        signal,
      });

      if (!res.ok) throw await httpErrorFromResponse(res, 'Gemini');

      const json = (await res.json()) as GeminiResponse;

      if (json.promptFeedback?.blockReason) {
        throw new LlmError(
          `Permintaan diblokir oleh filter keamanan Gemini (${json.promptFeedback.blockReason})`,
          { retryable: false, code: 'blocked' },
        );
      }

      const candidate = json.candidates?.[0];
      const finish = candidate?.finishReason;
      if (finish && finish !== 'STOP' && finish !== 'MAX_TOKENS') {
        throw new LlmError(`Gemini menghentikan respons sebelum selesai (${finish})`, {
          retryable: true,
          code: 'incomplete_response',
        });
      }

      const text = (candidate?.content?.parts ?? [])
        .map((p) => p.text ?? '')
        .join('')
        .trim();

      if (!text) {
        throw new LlmError('Respons Gemini kosong', { retryable: true, code: 'empty_response' });
      }

      return parseJsonLoose(text);
    },
  };
}
