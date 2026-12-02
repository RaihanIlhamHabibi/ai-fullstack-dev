import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';
import * as schema from './schema.js';

export type Db = PgDatabase<any, typeof schema>;
type RuntimeDb = NodePgDatabase<typeof schema>;

export interface DatabaseHandle {
  db: RuntimeDb;
  pool: Pool;
}

export function createDb(connectionString: string): DatabaseHandle {
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to connect to PostgreSQL.');
  }

  const pool = new Pool({
    connectionString,
    max: process.env.VERCEL ? 1 : 10,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  });
  pool.on('error', (error) => console.error('[db] idle PostgreSQL client error:', error));

  return { db: drizzle(pool, { schema }), pool };
}

export async function migrateDb(db: RuntimeDb, migrationsFolder: string): Promise<void> {
  await migrate(db, { migrationsFolder });
}
