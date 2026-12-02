import { LlmError } from '../../lib/errors.js';

/**
 * Parse a JSON value out of a raw model response. Handles the common failure
 * modes: markdown fences and extra prose around the JSON object.
 */
export function parseJsonLoose(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const body = fenced?.[1] ?? trimmed;

  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  const jsonText = start >= 0 && end > start ? body.slice(start, end + 1) : body;

  try {
    return JSON.parse(jsonText);
  } catch (error) {
    throw new LlmError('Output LLM bukan JSON yang valid', {
      retryable: true,
      code: 'invalid_json',
      details: jsonText.slice(0, 500),
      cause: error,
    });
  }
}

/** Turn a non-OK fetch Response into an LlmError, classifying retryability. */
export async function httpErrorFromResponse(res: Response, provider: string): Promise<LlmError> {
  let body = '';
  try {
    body = await res.text();
  } catch {
    /* ignore */
  }
  const snippet = body.slice(0, 300);
  const retryable = res.status === 429 || res.status >= 500;
  const code =
    res.status === 429 ? 'rate_limited' : res.status >= 500 ? 'provider_unavailable' : 'provider_rejected';

  return new LlmError(`${provider} mengembalikan HTTP ${res.status}${snippet ? `: ${snippet}` : ''}`, {
    retryable,
    code,
    details: { status: res.status, body: snippet },
  });
}
