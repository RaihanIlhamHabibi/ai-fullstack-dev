import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env, requireDatabaseUrl } from '../env.js';
import { createDb, migrateDb } from './index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(here, '../../drizzle-pg');

const { db, pool } = createDb(requireDatabaseUrl(env));
try {
  await migrateDb(db, migrationsFolder);
  console.log('PostgreSQL migrations applied.');
} finally {
  await pool.end();
}
