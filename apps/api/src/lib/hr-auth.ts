import { betterAuth } from 'better-auth';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import { pgTable, text } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';

export const HR_EMAIL = 'hr@example.com';
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const userTable = pgTable('user', { id: text('id').primaryKey(), email: text('email').notNull() });
const db = drizzle(pool);

const options = {
  database: pool,
  baseURL: process.env.BETTER_AUTH_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : process.env.V0_RUNTIME_URL),
  trustedOrigins: [
    ...(process.env.NODE_ENV === 'development' ? [
      'http://localhost:3000',
      ...[process.env.V0_RUNTIME_URL, process.env.V0_DEV_APP_URL, process.env.V0_BUILD_URL, process.env.V0_SANDBOX_URL].filter((value): value is string => Boolean(value)),
    ] : []),
    ...(process.env.NODE_ENV === 'production' ? [
      ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
      ...(process.env.VERCEL_PROJECT_PRODUCTION_URL ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`] : []),
    ] : []),
  ],
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  ...(process.env.NODE_ENV === 'development' ? { advanced: { defaultCookieAttributes: { sameSite: 'none' as const, secure: true } } } : {}),
};

export const auth = betterAuth({ ...options, emailAndPassword: { enabled: true, disableSignUp: true } });

let setup: Promise<void> | undefined;
export function ensureHrAccount(): Promise<void> {
  if (!setup) {
    setup = (async () => {
      const existing = await db.select({ id: userTable.id }).from(userTable).where(eq(userTable.email, HR_EMAIL)).limit(1);
      if (existing.length) return;
      const password = process.env.HR_INITIAL_PASSWORD;
      if (!password || password.length < 12) throw new Error('HR_INITIAL_PASSWORD must contain at least 12 characters.');
      const bootstrap = betterAuth({ ...options, emailAndPassword: { enabled: true, autoSignIn: false } });
      await bootstrap.api.signUpEmail({ body: { name: 'HR', email: HR_EMAIL, password } });
    })().catch((error) => { setup = undefined; throw error; });
  }
  return setup;
}
