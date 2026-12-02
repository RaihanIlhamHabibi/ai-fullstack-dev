import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './postgres-schema.js';

export function createPostgresDb(connectionString: string) {
  if (!connectionString) throw new Error('DATABASE_URL is required for the ATS database.');
  const pool = new Pool({ connectionString });
  return { db: drizzle(pool, { schema }), pool };
}

export type PostgresDb = ReturnType<typeof createPostgresDb>['db'];
