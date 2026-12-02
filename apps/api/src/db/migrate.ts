import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../env.js';
import { createDb, migrateDb } from './index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(here, '../../drizzle');

const { db, sqlite } = createDb(env.DATABASE_PATH);
migrateDb(db, migrationsFolder);
sqlite.close();

console.log(`Migrations applied to ${env.DATABASE_PATH}`);
