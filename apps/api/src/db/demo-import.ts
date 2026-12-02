import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from './index.js';
import { candidateAccounts, candidates, jobs, requirementAnalyses, requirements } from './schema.js';
import { hashPassword } from '../services/auth/password.js';
import { extractPdfText } from '../services/pdf.js';

const jobSchema = z.object({ id: z.string(), title: z.string(), description: z.string(), requirements: z.array(z.object({ text: z.string(), type: z.enum(['must', 'nice']) })) });
const resultSchema = z.object({ name: z.string(), job_id: z.string(), job: z.string(), score: z.number().int().min(0).max(100), summary: z.string(), analysis_status: z.literal('success'), analyzedAt: z.string().datetime({ offset: true }), requirements: z.array(z.object({ requirement: z.string(), type: z.enum(['must', 'optional']), verdict: z.enum(['met', 'partial', 'not_met']), evidence: z.string().nullable() })) });

export async function importDemo(db: Db, datasetDir: string): Promise<void> {
  const dataset = z.array(jobSchema).length(2).parse(JSON.parse(await readFile(path.join(datasetDir, 'jobs.json'), 'utf8')));
  const snapshot = z.object({ results: z.array(resultSchema).length(8) }).parse(JSON.parse(await readFile(path.join(datasetDir, 'analysis-results.json'), 'utf8')));
  const files = (await readdir(path.join(datasetDir, 'cvs'))).filter((name) => name.endsWith('.pdf')).sort();
  if (files.length !== 8 || new Set(dataset.map((job) => job.id)).size !== 2) throw new Error('Dataset demo tidak lengkap.');

  const prepared = await Promise.all(files.map(async (file) => {
    if (!/^(fe|hr)-\d{2}-[a-z]+(?:-[a-z]+)+\.pdf$/.test(file)) throw new Error(`Nama CV tidak dikenali: ${file}`);
    const name = file.replace(/\.pdf$/, '').replace(/^(fe|hr)-\d+-/, '').split('-').map((part) => part[0]!.toUpperCase() + part.slice(1)).join(' ');
    const jobId = file.startsWith('fe-') ? 'fe-dev' : 'hr-generalist';
    const job = dataset.find((item) => item.id === jobId);
    const matches = snapshot.results.filter((result) => result.name === name && result.job_id === jobId);
    if (!job || matches.length !== 1 || matches[0]!.job !== job.title) throw new Error(`Snapshot tidak cocok: ${file}`);
    const result = matches[0]!;
    if (result.requirements.length !== job.requirements.length || job.requirements.some((requirement, position) => {
      const analysis = result.requirements[position];
      return !analysis || analysis.requirement !== requirement.text || analysis.type !== (requirement.type === 'nice' ? 'optional' : 'must');
    })) throw new Error(`Persyaratan snapshot tidak cocok: ${file}`);
    const resumeText = await extractPdfText(await readFile(path.join(datasetDir, 'cvs', file)));
    const emails = [...new Set((resumeText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? []).map((email) => email.toLowerCase()))];
    const expectedEmail = `${name.toLowerCase().replace(/\s+/g, '.')}@example.com`;
    if (emails.length !== 1 || emails[0] !== expectedEmail) throw new Error(`Email dalam CV tidak cocok: ${file}`);
    return { file, name, email: expectedEmail, jobId, result, resumeText, passwordHash: hashPassword(name.split(' ')[0]!.toLowerCase()) };
  }));
  if (new Set(prepared.map((item) => item.email)).size !== 8 || new Set(snapshot.results.map((item) => `${item.job_id}:${item.name}`)).size !== 8) throw new Error('Identitas demo duplikat.');

  await db.transaction(async (tx) => {
    for (const item of dataset) {
      const [existing] = await tx.select().from(jobs).where(eq(jobs.id, item.id));
      if (existing) {
        if (!existing.isDemo || existing.title !== item.title || existing.description !== item.description) throw new Error(`Konflik lowongan: ${item.id}`);
        const existingRequirements = await tx.select().from(requirements).where(eq(requirements.jobId, item.id));
        if (existingRequirements.length !== item.requirements.length || item.requirements.some((requirement, position) => !existingRequirements.some((row) => row.id === `demo:${item.id}:requirement:${position}` && row.position === position && row.text === requirement.text && row.type === (requirement.type === 'nice' ? 'optional' : 'must')))) throw new Error(`Konflik persyaratan: ${item.id}`);
      } else {
        await tx.insert(jobs).values({ id: item.id, title: item.title, description: item.description, isDemo: true });
        await tx.insert(requirements).values(item.requirements.map((requirement, position) => ({ id: `demo:${item.id}:requirement:${position}`, jobId: item.id, text: requirement.text, type: requirement.type === 'nice' ? 'optional' as const : 'must' as const, position })));
      }
    }
    for (const item of prepared) {
      const [account] = await tx.select().from(candidateAccounts).where(eq(candidateAccounts.email, item.email));
      if (account && (!account.isDemo || account.name !== item.name)) throw new Error(`Konflik akun: ${item.email}`);
      if (!account) await tx.insert(candidateAccounts).values({ email: item.email, name: item.name, passwordHash: item.passwordHash, isDemo: true });
      const existing = await tx.select().from(candidates).where(and(eq(candidates.jobId, item.jobId), eq(candidates.email, item.email)));
      if (existing.length) {
        if (existing.length !== 1 || !existing[0]!.isDemo || existing[0]!.id !== `demo:${item.email}` || existing[0]!.name !== item.name) throw new Error(`Konflik kandidat: ${item.email}`);
        continue;
      }
      const candidateId = `demo:${item.email}`;
      await tx.insert(candidates).values({ id: candidateId, jobId: item.jobId, name: item.name, email: item.email, resumeFileName: item.file, resumeText: item.resumeText, isDemo: true, analysisStatus: 'success', analysisAttempts: 1, score: item.result.score, summary: item.result.summary, analyzedAt: new Date(item.result.analyzedAt) });
      await tx.insert(requirementAnalyses).values(item.result.requirements.map((result, position) => ({ id: `demo:${item.email}:analysis:${position}`, candidateId, requirementId: `demo:${item.jobId}:requirement:${position}`, verdict: result.verdict, evidence: result.evidence })));
    }
  });
}
