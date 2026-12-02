import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';
import { z } from 'zod';

const here = path.dirname(fileURLToPath(import.meta.url));

// Load variables from the repository root `.env` first, then let an app-local
// `apps/api/.env` override it. Both files are optional: in Docker the values are
// injected by docker-compose, so no file is needed at all.
loadEnv({ path: path.resolve(here, '../../../.env'), quiet: true });
loadEnv({ path: path.resolve(here, '../.env'), quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8787),
  DATABASE_URL: z.string().url().optional(),
  POSTGRES_URL: z.string().url().optional(),
  RESUME_STORAGE_PROVIDER: z.enum(['local', 'vercel_blob']).default('local'),
  RESUME_STORAGE_PATH: z.string().min(1).default('./data/resumes'),
  BLOB_READ_WRITE_TOKEN: z.string().optional(),
  BLOB_STORE_ID: z.string().optional(),
  VERCEL_OIDC_TOKEN: z.string().optional(),
  CORS_ORIGIN: z.string().default('*'),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(5 * 1024 * 1024),
  HR_ADMIN_EMAIL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().trim().email().optional(),
  ),
  HR_ADMIN_PASSWORD: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).max(128).optional(),
  ),

  LLM_PROVIDER: z.enum(['gemini', 'openrouter', 'mock']).default('gemini'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_MODEL: z.string().default('google/gemini-2.0-flash-exp:free'),
  OPENROUTER_BASE_URL: z.string().default('https://openrouter.ai/api/v1'),

  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(45_000),
  LLM_MAX_RETRIES: z.coerce.number().int().min(0).max(10).default(3),
}).superRefine((config, context) => {
  if (Boolean(config.HR_ADMIN_EMAIL) !== Boolean(config.HR_ADMIN_PASSWORD)) {
    context.addIssue({
      code: 'custom',
      path: ['HR_ADMIN_PASSWORD'],
      message: 'Set both HR_ADMIN_EMAIL and HR_ADMIN_PASSWORD to enable HR login.',
    });
  }
});

export type Env = z.infer<typeof envSchema>;

function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return result.data;
}

export const env: Env = parseEnv(process.env);

/** Fail fast with a clear message when the selected provider has no API key. */
export function assertProviderConfigured(config: Env): void {
  if (config.LLM_PROVIDER === 'gemini' && !config.GEMINI_API_KEY) {
    throw new Error(
      'LLM_PROVIDER=gemini but GEMINI_API_KEY is empty. Add it to .env (see .env.example) or set LLM_PROVIDER=mock.',
    );
  }
  if (config.LLM_PROVIDER === 'openrouter' && !config.OPENROUTER_API_KEY) {
    throw new Error(
      'LLM_PROVIDER=openrouter but OPENROUTER_API_KEY is empty. Add it to .env (see .env.example) or set LLM_PROVIDER=mock.',
    );
  }
}

export function assertHrAdminConfigured(config: Env): void {
  if (config.NODE_ENV === 'production' && (!config.HR_ADMIN_EMAIL || !config.HR_ADMIN_PASSWORD)) {
    throw new Error(
      'HR_ADMIN_EMAIL and HR_ADMIN_PASSWORD are required in production to protect HR data.',
    );
  }
}

export function getDatabaseUrl(config: Env): string | undefined {
  return config.DATABASE_URL ?? config.POSTGRES_URL;
}

export function requireDatabaseUrl(config: Env): string {
  const url = getDatabaseUrl(config);
  if (!url) {
    throw new Error('DATABASE_URL is required. Start PostgreSQL with Docker or configure Neon.');
  }
  return url;
}

export function assertResumeStorageConfigured(config: Env): void {
  if (
    config.RESUME_STORAGE_PROVIDER === 'vercel_blob' &&
    !config.BLOB_READ_WRITE_TOKEN &&
    !(config.BLOB_STORE_ID && config.VERCEL_OIDC_TOKEN)
  ) {
    throw new Error(
      'Private Vercel Blob requires BLOB_READ_WRITE_TOKEN or the BLOB_STORE_ID and VERCEL_OIDC_TOKEN integration variables.',
    );
  }
}
