import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, eq } from 'drizzle-orm';
import { env, requireDatabaseUrl } from '../env.js';
import { createDb, migrateDb } from './index.js';
import { candidateAccounts, candidates, jobs, requirements, type RequirementType } from './schema.js';
import { analyzeCandidate, type AnalysisDeps } from '../services/analyze.js';
import { hashPassword } from '../services/auth/password.js';
import { createLlmProvider } from '../services/llm/index.js';
import { extractPdfText } from '../services/pdf.js';
import { createResumeStorage, type ResumeStorage } from '../services/resume-storage.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(here, '../../drizzle-pg');
const datasetDir = path.resolve(here, '../../../../dataset');

interface DatasetJob {
  id: string;
  title: string;
  description: string;
  requirements: { text: string; type: 'must' | 'nice' }[];
}

function jobIdForCv(fileName: string): string | null {
  if (fileName.startsWith('fe-')) return 'fe-dev';
  if (fileName.startsWith('hr-')) return 'hr-generalist';
  return null;
}

function nameFromFileName(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, '')
    .replace(/^(fe|hr)-\d+-/, '')
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

async function seedJobs(db: ReturnType<typeof createDb>['db']): Promise<void> {
  const raw = fs.readFileSync(path.join(datasetDir, 'jobs.json'), 'utf8');
  const dataset: DatasetJob[] = JSON.parse(raw);

  for (const item of dataset) {
    const [existing] = await db.select().from(jobs).where(eq(jobs.id, item.id));
    if (existing) {
      console.log(`skip  job ${item.id} (sudah ada)`);
      continue;
    }
    await db.transaction(async (tx) => {
      await tx.insert(jobs).values({ id: item.id, title: item.title, description: item.description });
      await tx.insert(requirements)
        .values(
          item.requirements.map((r, position) => {
            const type: RequirementType = r.type === 'nice' ? 'optional' : 'must';
            return { jobId: item.id, text: r.text, type, position };
          }),
        );
    });
    console.log(`seed  job ${item.id} (${item.title})`);
  }
}

async function seedDemoAccounts(db: ReturnType<typeof createDb>['db']): Promise<void> {
  const cvDir = path.join(datasetDir, 'cvs');
  if (!fs.existsSync(cvDir)) {
    console.warn(`Folder CV tidak ditemukan: ${cvDir}`);
    return;
  }

  const files = fs.readdirSync(cvDir).filter((f) => f.toLowerCase().endsWith('.pdf'));
  for (const file of files) {
    const name = nameFromFileName(file);
    const email = `${name.toLowerCase().replace(/\s+/g, '.')}@example.com`;
    const firstName = name.split(/\s+/)[0]?.toLowerCase();
    if (!firstName) continue;

    await db
      .insert(candidateAccounts)
      .values({ email, name, passwordHash: hashPassword(firstName) })
      .onConflictDoNothing();
    console.log(`seed akun demo ${email}`);
  }
}

async function seedCandidates(
  db: ReturnType<typeof createDb>['db'],
  analysis: AnalysisDeps,
  resumeStorage: ResumeStorage,
): Promise<void> {
  const cvDir = path.join(datasetDir, 'cvs');
  if (!fs.existsSync(cvDir)) {
    console.warn(`Folder CV tidak ditemukan: ${cvDir}`);
    return;
  }

  const files = fs.readdirSync(cvDir).filter((f) => f.toLowerCase().endsWith('.pdf'));
  for (const file of files) {
    const jobId = jobIdForCv(file);
    if (!jobId) continue;

    const name = nameFromFileName(file);
    const email = `${name.toLowerCase().replace(/\s+/g, '.')}@example.com`;

    const [existing] = await db
      .select()
      .from(candidates)
      .where(and(eq(candidates.jobId, jobId), eq(candidates.email, email)));
    const pdf = fs.readFileSync(path.join(cvDir, file));
    if (existing) {
      if (!existing.resumeStorageKey) {
        const resumeStorageKey = await resumeStorage.saveResume(existing.id, pdf);
        await db
          .update(candidates)
          .set({ resumeStorageKey })
          .where(eq(candidates.id, existing.id));
        console.log(`backfill CV asli ${name}`);
      }
      console.log(`skip  kandidat ${name} (sudah ada)`);
      continue;
    }

    let resumeText: string;
    try {
      resumeText = await extractPdfText(pdf);
    } catch (error) {
      console.warn(`lewat kandidat ${name}: ${(error as Error).message}`);
      continue;
    }

    const id = crypto.randomUUID();
    const resumeStorageKey = await resumeStorage.saveResume(id, pdf);
    try {
      await db.insert(candidates).values({
        id,
        jobId,
        name,
        email,
        resumeFileName: file,
        resumeStorageKey,
        resumeText,
        analysisStatus: 'pending',
      });
    } catch (error) {
      await resumeStorage.deleteResume(resumeStorageKey);
      throw error;
    }

    await analyzeCandidate(analysis, id);
    console.log(`seed  kandidat ${name} -> ${jobId}`);
  }
}

async function main(): Promise<void> {
  const { db, pool } = createDb(requireDatabaseUrl(env));
  const resumeStorage = createResumeStorage(env.RESUME_STORAGE_PROVIDER, env.RESUME_STORAGE_PATH);
  try {
    await migrateDb(db, migrationsFolder);

    await seedJobs(db);
    await seedDemoAccounts(db);

    if (process.env.SEED_CANDIDATES === 'true') {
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
      };
      console.log(`\nMenganalisis CV dummy dengan provider: ${llm.name}\n`);
      await seedCandidates(db, analysis, resumeStorage);
    }

    console.log('\nSeed selesai.');
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Seed gagal:', error);
  process.exit(1);
});
