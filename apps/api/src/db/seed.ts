import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../env.js';
import { createDb } from './index.js';
import { importDemo } from './demo-import.js';

const datasetDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../dataset');
const { db, pool } = createDb(env.DATABASE_URL);
try {
  await importDemo(db, datasetDir);
  console.log('Impor demo selesai: 2 lowongan, 8 kandidat dan hasil analisis.');
} finally {
  await pool.end();
}
