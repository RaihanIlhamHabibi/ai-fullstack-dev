import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import type { NextConfig } from 'next';

// Single source of truth for configuration: the repo-root `.env` (see
// .env.example). A local apps/web/.env can still override individual values.
loadEnv({ path: path.resolve(__dirname, '../../.env') });
loadEnv({ path: path.resolve(__dirname, '.env') });

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: path.resolve(__dirname, '../..'),
  transpilePackages: ['@ats/api'],
};

export default nextConfig;
