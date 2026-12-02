import { LlmError, toLlmError } from '../../lib/errors.js';
import { analysisResultSchema, type AnalysisResult, type LlmRequirementResult } from '../../schemas/analysis.js';
import { createGeminiProvider } from './gemini.js';
import { createMockProvider } from './mock.js';
import { createOpenRouterProvider } from './openrouter.js';
import type { AnalyzeInput, JobForAnalysis, LlmProvider } from './types.js';

export type { AnalyzeInput, JobForAnalysis, LlmProvider } from './types.js';

export type LlmProviderName = 'gemini' | 'openrouter' | 'mock';

export interface LlmConfig {
  provider: LlmProviderName;
  geminiApiKey?: string;
  geminiModel: string;
  openrouterApiKey?: string;
  openrouterModel: string;
  openrouterBaseUrl: string;
}

export interface AnalyzeOptions {
  timeoutMs: number;
  maxRetries: number;
  /** Called before each attempt — handy for logging/observability. */
  onAttempt?: (attempt: number, total: number) => void;
  /** Override the retry delay (used by tests to keep them fast). */
  retryDelay?: (attempt: number) => number;
}

export function createLlmProvider(config: LlmConfig): LlmProvider {
  switch (config.provider) {
    case 'gemini':
      if (!config.geminiApiKey) {
        throw new Error('GEMINI_API_KEY wajib diisi saat LLM_PROVIDER=gemini');
      }
      return createGeminiProvider({ apiKey: config.geminiApiKey, model: config.geminiModel });
    case 'openrouter':
      if (!config.openrouterApiKey) {
        throw new Error('OPENROUTER_API_KEY wajib diisi saat LLM_PROVIDER=openrouter');
      }
      return createOpenRouterProvider({
        apiKey: config.openrouterApiKey,
        model: config.openrouterModel,
        baseUrl: config.openrouterBaseUrl,
      });
    case 'mock':
      return createMockProvider();
    default: {
      const exhaustive: never = config.provider;
      throw new Error(`LLM_PROVIDER tidak dikenal: ${String(exhaustive)}`);
    }
  }
}

export function createAvailableLlmProvider(config: LlmConfig): LlmProvider {
  const missingKey = config.provider === 'gemini' && !config.geminiApiKey
    ? 'GEMINI_API_KEY'
    : config.provider === 'openrouter' && !config.openrouterApiKey
      ? 'OPENROUTER_API_KEY'
      : null;

  if (!missingKey) return createLlmProvider(config);

  return {
    name: `${config.provider} (not configured)`,
    async generate() {
      throw new LlmError(`Analisis AI tidak tersedia: ${missingKey} belum dikonfigurasi.`, {
        retryable: false,
        code: 'provider_not_configured',
      });
    },
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Exponential backoff with jitter: 0.8s, 1.6s, 3.2s ... capped at ~8s. */
function backoffDelay(attempt: number): number {
  const base = Math.min(800 * 2 ** (attempt - 1), 8000);
  return base + Math.floor(Math.random() * 250);
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function normalizeEvidence(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Reconcile the model's per-requirement verdicts with the job's requirement
 * list so the persisted result always covers every requirement, in order.
 * Evidence is kept only when it can be verified as a quote from the CV.
 */
function finalize(result: AnalysisResult, input: AnalyzeInput): AnalysisResult {
  const { job, resumeText } = input;
  const byIndex = new Map<number, LlmRequirementResult>();
  const byText = new Map<string, LlmRequirementResult>();
  for (const item of result.requirements) {
    if (typeof item.index === 'number' && !byIndex.has(item.index)) byIndex.set(item.index, item);
    const key = normalizeKey(item.requirement);
    if (key && !byText.has(key)) byText.set(key, item);
  }

  const positional = result.requirements;
  const requirements = job.requirements.map((jobReq, i) => {
    const found =
      byIndex.get(jobReq.index) ??
      byText.get(normalizeKey(jobReq.text)) ??
      (positional.length === job.requirements.length ? positional[i] : undefined);

    if (found) {
      return {
        index: jobReq.index,
        requirement: jobReq.text,
        verdict: found.verdict,
        evidence:
          normalizeEvidence(found.evidence) &&
          normalizeEvidence(resumeText).includes(normalizeEvidence(found.evidence))
            ? found.evidence.trim()
            : '',
      };
    }
    return {
      index: jobReq.index,
      requirement: jobReq.text,
      verdict: 'not_met' as const,
      evidence: '',
    };
  });

  return { ...result, requirements };
}

/**
 * Call the provider with a hard timeout, retry on retryable failures
 * (timeouts, 429, 5xx, malformed JSON) and validate the output against the
 * analysis schema. Always resolves to a schema-valid `AnalysisResult`.
 */
export async function analyzeResume(
  provider: LlmProvider,
  input: AnalyzeInput,
  options: AnalyzeOptions,
): Promise<AnalysisResult> {
  const total = options.maxRetries + 1;
  let lastError: LlmError | undefined;

  for (let attempt = 1; attempt <= total; attempt++) {
    options.onAttempt?.(attempt, total);

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, options.timeoutMs);

    try {
      const raw = await provider.generate(input, controller.signal);
      const parsed = analysisResultSchema.safeParse(raw);

      if (!parsed.success) {
        throw new LlmError('Output LLM tidak sesuai skema yang diharapkan', {
          retryable: true,
          code: 'invalid_output',
          details: parsed.error.issues.slice(0, 10),
        });
      }

      return finalize(parsed.data, input);
    } catch (error) {
      const llmError = timedOut
        ? new LlmError(`LLM melewati batas waktu ${options.timeoutMs}ms`, {
            retryable: true,
            code: 'timeout',
            cause: error,
          })
        : toLlmError(error);

      lastError = llmError;
      if (!llmError.retryable || attempt >= total) throw llmError;

      const delay = options.retryDelay ? options.retryDelay(attempt) : backoffDelay(attempt);
      if (delay > 0) await sleep(delay);
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new LlmError('Analisis gagal tanpa error terperinci', { retryable: false, code: 'unknown_error' });
}
