import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import type { NextConfig } from 'next';

// Single source of truth for configuration: the repo-root `.env` (see
// .env.example). A local apps/web/.env can still override individual values.
loadEnv({ path: path.resolve(__dirname, '../../.env') });
loadEnv({ path: path.resolve(__dirname, '.env') });

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The Hono API is reached server-side via the API_URL env var; the browser
  // only ever talks to this app's own `/api/backend/*` proxy (see
  // src/app/api/backend/[...path]/route.ts).
};

export default nextConfig;
