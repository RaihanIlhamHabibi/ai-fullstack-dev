import { describe, expect, it, vi } from 'vitest';
import { LlmError } from '../src/lib/errors.js';
import { assertProviderConfigured, env } from '../src/env.js';
import { createGeminiProvider } from '../src/services/llm/gemini.js';
import { parseJsonLoose } from '../src/services/llm/http.js';
import { analyzeResume, createAvailableLlmProvider } from '../src/services/llm/index.js';
import type { AnalyzeInput, LlmProvider } from '../src/services/llm/types.js';

const input: AnalyzeInput = {
  job: {
    id: 'job-1',
    title: 'Frontend Developer',
    description: 'Membangun dashboard HRIS.',
    requirements: [
      { index: 0, text: 'Menguasai TypeScript', type: 'must' },
      { index: 1, text: 'Terbiasa Tailwind CSS', type: 'optional' },
    ],
  },
  resumeText: 'Raka Pratama — 3 tahun pengalaman dengan TypeScript dan React.',
};

const validResult = {
  profile: { name: 'Raka', years_experience: 3, skills: ['TypeScript'], education: null },
  requirements: [
    { index: 0, requirement: 'Menguasai TypeScript', verdict: 'met', evidence: 'TypeScript' },
    { index: 1, requirement: 'Terbiasa Tailwind CSS', verdict: 'not_met', evidence: '' },
  ],
  summary: 'Kandidat cocok untuk posisi ini',
  score: 80,
};

function fakeProvider(
  generate: (input: AnalyzeInput, signal: AbortSignal) => Promise<unknown>,
): LlmProvider {
  return { name: 'fake', generate };
}

const fastOptions = { timeoutMs: 1000, maxRetries: 2, retryDelay: () => 0 };

describe('LLM provider configuration', () => {
  it('requires an API key for the selected real provider', () => {
    expect(() =>
      assertProviderConfigured({
        ...env,
        LLM_PROVIDER: 'gemini',
        GEMINI_API_KEY: '',
      }),
    ).toThrow('GEMINI_API_KEY is empty');
  });

  it('allows mock only when it is explicitly selected', () => {
    expect(() =>
      assertProviderConfigured({
        ...env,
        LLM_PROVIDER: 'mock',
        GEMINI_API_KEY: '',
        OPENROUTER_API_KEY: '',
      }),
    ).not.toThrow();
  });
});

describe('API availability without an AI key', () => {
  it.each([
    ['gemini', 'GEMINI_API_KEY'],
    ['openrouter', 'OPENROUTER_API_KEY'],
  ] as const)('keeps %s unavailable without using mock data', async (provider, key) => {
    const llm = createAvailableLlmProvider({
      provider,
      geminiApiKey: '',
      geminiModel: 'test-model',
      openrouterApiKey: '',
      openrouterModel: 'test-model',
      openrouterBaseUrl: 'https://example.com',
    });

    expect(llm.name).toBe(`${provider} (not configured)`);
    await expect(analyzeResume(llm, input, fastOptions)).rejects.toMatchObject({
      message: expect.stringContaining(key),
      code: 'provider_not_configured',
      retryable: false,
    });
  });
});

describe('Gemini provider', () => {
  it('sends the CV and job requirements to Gemini with structured output', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({
        candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(validResult) }] } }],
      }), { status: 200, headers: { 'content-type': 'application/json' } }),
    );

    try {
      const provider = createGeminiProvider({ apiKey: 'test-key', model: 'test-model' });
      const result = await provider.generate(input, new AbortController().signal);
      const [url, options] = fetchSpy.mock.calls[0]!;
      const request = JSON.parse(String(options?.body));

      expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent');
      expect(options?.headers).toMatchObject({ 'x-goog-api-key': 'test-key' });
      expect(request.generationConfig.responseMimeType).toBe('application/json');
      expect(JSON.stringify(request.contents)).toContain(input.resumeText);
      expect(JSON.stringify(request.contents)).toContain(input.job.requirements[0]!.text);
      expect(result).toEqual(validResult);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('reports safety blocks without retrying', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } }), { status: 200 }),
    );

    try {
      const provider = createGeminiProvider({ apiKey: 'test-key', model: 'test-model' });
      await expect(provider.generate(input, new AbortController().signal)).rejects.toMatchObject({
        code: 'blocked',
        retryable: false,
      });
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe('analyzeResume', () => {
  it('returns a validated result on the first attempt', async () => {
    const generate = vi.fn().mockResolvedValue(validResult);

    const result = await analyzeResume(fakeProvider(generate), input, fastOptions);

    expect(generate).toHaveBeenCalledTimes(1);
    expect(result.score).toBe(80);
    expect(result.requirements.map((r) => r.verdict)).toEqual(['met', 'not_met']);
  });

  it('retries transient failures and eventually succeeds', async () => {
    const generate = vi
      .fn()
      .mockRejectedValueOnce(new LlmError('rate limited', { retryable: true, code: 'rate_limited' }))
      .mockResolvedValueOnce(validResult);

    const result = await analyzeResume(fakeProvider(generate), input, fastOptions);

    expect(generate).toHaveBeenCalledTimes(2);
    expect(result.score).toBe(80);
  });

  it('does not retry non-retryable errors', async () => {
    const generate = vi
      .fn()
      .mockRejectedValue(new LlmError('model refused', { retryable: false, code: 'refusal' }));

    await expect(analyzeResume(fakeProvider(generate), input, { ...fastOptions, maxRetries: 3 })).rejects.toMatchObject(
      { code: 'refusal' },
    );
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('gives up after exhausting all retries', async () => {
    const generate = vi
      .fn()
      .mockRejectedValue(new LlmError('boom', { retryable: true, code: 'provider_unavailable' }));

    await expect(
      analyzeResume(fakeProvider(generate), input, { ...fastOptions, maxRetries: 2 }),
    ).rejects.toBeInstanceOf(LlmError);
    expect(generate).toHaveBeenCalledTimes(3);
  });

  it('retries when the model output does not match the schema', async () => {
    const generate = vi.fn().mockResolvedValueOnce({ foo: 'bar' }).mockResolvedValueOnce(validResult);

    const result = await analyzeResume(fakeProvider(generate), input, fastOptions);

    expect(generate).toHaveBeenCalledTimes(2);
    expect(result.requirements).toHaveLength(2);
  });

  it('aborts a slow call and retries with a timeout error', async () => {
    let calls = 0;
    const generate = vi.fn((_input: AnalyzeInput, signal: AbortSignal) => {
      calls += 1;
      if (calls === 1) {
        return new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        });
      }
      return Promise.resolve(validResult);
    });

    const result = await analyzeResume(fakeProvider(generate), input, {
      ...fastOptions,
      timeoutMs: 20,
    });

    expect(result.score).toBe(80);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('fills in missing requirement verdicts so every requirement is covered', async () => {
    const generate = vi.fn().mockResolvedValue({
      ...validResult,
      requirements: [{ index: 0, requirement: 'Menguasai TypeScript', verdict: 'met', evidence: 'TS' }],
    });

    const result = await analyzeResume(fakeProvider(generate), input, fastOptions);

    expect(result.requirements).toHaveLength(2);
    expect(result.requirements[0]!.verdict).toBe('met');
    expect(result.requirements[1]!.verdict).toBe('not_met');
    expect(result.requirements[1]!.requirement).toBe('Terbiasa Tailwind CSS');
  });

  it('reconciles verdicts by requirement text when the index is missing', async () => {
    const generate = vi.fn().mockResolvedValue({
      ...validResult,
      requirements: [
        { requirement: 'Terbiasa Tailwind CSS', verdict: 'partial', evidence: 'tailwind' },
        { requirement: 'Menguasai TypeScript', verdict: 'met', evidence: 'TS' },
      ],
    });

    const result = await analyzeResume(fakeProvider(generate), input, fastOptions);

    expect(result.requirements[0]!.verdict).toBe('met');
    expect(result.requirements[1]!.verdict).toBe('partial');
  });

  it('keeps only evidence that can be verified in the CV text', async () => {
    const generate = vi.fn().mockResolvedValue({
      ...validResult,
      requirements: [
        { index: 0, requirement: 'Menguasai TypeScript', verdict: 'met', evidence: 'Built apps with TypeScript' },
        { index: 1, requirement: 'Terbiasa Tailwind CSS', verdict: 'not_met', evidence: '' },
      ],
    });

    const result = await analyzeResume(fakeProvider(generate), input, fastOptions);

    expect(result.requirements[0]!.evidence).toBe('');
    expect(result.requirements[1]!.evidence).toBe('');
  });

  it('accepts a verbatim quote across normalized whitespace and casing', async () => {
    const generate = vi.fn().mockResolvedValue({
      ...validResult,
      requirements: [
        { index: 0, requirement: 'Menguasai TypeScript', verdict: 'met', evidence: 'TYPEScript   dan React.' },
        { index: 1, requirement: 'Terbiasa Tailwind CSS', verdict: 'not_met', evidence: '' },
      ],
    });

    const result = await analyzeResume(fakeProvider(generate), input, fastOptions);

    expect(result.requirements[0]!.evidence).toBe('TYPEScript   dan React.');
  });
});

describe('parseJsonLoose', () => {
  it('parses fenced JSON', () => {
    expect(parseJsonLoose('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it('parses JSON surrounded by prose', () => {
    expect(parseJsonLoose('Tentu, ini hasilnya: {"score": 90} semoga membantu')).toEqual({ score: 90 });
  });

  it('throws a retryable LlmError on invalid JSON', () => {
    try {
      parseJsonLoose('ini bukan json');
      throw new Error('seharusnya melempar error');
    } catch (error) {
      expect(error).toBeInstanceOf(LlmError);
      expect((error as LlmError).retryable).toBe(true);
      expect((error as LlmError).code).toBe('invalid_json');
    }
  });
});
