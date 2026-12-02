import { waitUntil } from '@vercel/functions';
import { createApp } from './app.js';
import { createDb } from './db/index.js';
import {
  assertHrAdminConfigured,
  assertProviderConfigured,
  assertResumeStorageConfigured,
  env,
  requireDatabaseUrl,
} from './env.js';
import type { AnalysisDeps } from './services/analyze.js';
import { createLlmProvider } from './services/llm/index.js';
import { createResumeStorage } from './services/resume-storage.js';

let appPromise: Promise<ReturnType<typeof createApp>> | undefined;

function getApp(): Promise<ReturnType<typeof createApp>> {
  appPromise ??= Promise.resolve().then(() => {
    assertProviderConfigured(env);
    assertHrAdminConfigured(env);
    if (env.RESUME_STORAGE_PROVIDER !== 'vercel_blob') {
      throw new Error('Set RESUME_STORAGE_PROVIDER=vercel_blob on Vercel to keep uploaded CVs persistent.');
    }
    assertResumeStorageConfigured(env);

    const connectionString = requireDatabaseUrl(env);
    const { db } = createDb(connectionString);
    const llm = createLlmProvider({
      provider: env.LLM_PROVIDER,
      geminiApiKey: env.GEMINI_API_KEY,
      geminiModel: env.GEMINI_MODEL,
      openrouterApiKey: env.OPENROUTER_API_KEY,
      openrouterModel: env.OPENROUTER_MODEL,
      openrouterBaseUrl: env.OPENROUTER_BASE_URL,
    });
    const analysis: AnalysisDeps = {
      db,
      llm,
      timeoutMs: env.LLM_TIMEOUT_MS,
      maxRetries: env.LLM_MAX_RETRIES,
      logger: console,
      waitUntil,
    };

    return createApp({
      db,
      analysis,
      corsOrigin: env.CORS_ORIGIN,
      secureCookies: true,
      maxUploadBytes: env.MAX_UPLOAD_BYTES,
      hrAdminEmail: env.HR_ADMIN_EMAIL,
      hrAdminPassword: env.HR_ADMIN_PASSWORD,
      resumeStorage: createResumeStorage(env.RESUME_STORAGE_PROVIDER, env.RESUME_STORAGE_PATH),
    });
  });
  return appPromise;
}

export async function dispatchApiRequest(
  app: ReturnType<typeof createApp>,
  request: Request,
): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/backend')) {
    url.pathname = url.pathname.replace(/^\/api\/backend(?=\/|$)/, '/api');
  }
  if (!url.pathname.startsWith('/api/')) return new Response('Not Found', { status: 404 });
  return app.fetch(new Request(url, request));
}

export async function handle(request: Request): Promise<Response> {
  return dispatchApiRequest(await getApp(), request);
}
