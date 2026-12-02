import 'server-only';
import { after } from 'next/server';
import { createApp } from '../../../api/src/app';
import { createDb } from '../../../api/src/db/index';
import { env } from '../../../api/src/env';
import { createAvailableLlmProvider } from '../../../api/src/services/llm/index';

const { db } = createDb(env.DATABASE_URL);
const llm = createAvailableLlmProvider({
  provider: env.LLM_PROVIDER,
  geminiApiKey: env.GEMINI_API_KEY,
  geminiModel: env.GEMINI_MODEL,
  openrouterApiKey: env.OPENROUTER_API_KEY,
  openrouterModel: env.OPENROUTER_MODEL,
  openrouterBaseUrl: env.OPENROUTER_BASE_URL,
});

export const backend = createApp({
  db,
  analysis: {
    db,
    llm,
    timeoutMs: Math.min(env.LLM_TIMEOUT_MS, 30_000),
    maxRetries: Math.min(env.LLM_MAX_RETRIES, 1),
    logger: console,
    defer: (work) => after(() => work),
  },
  secureCookies: env.NODE_ENV === 'production',
  maxUploadBytes: 4 * 1024 * 1024,
  logRequests: env.NODE_ENV !== 'test',
});
