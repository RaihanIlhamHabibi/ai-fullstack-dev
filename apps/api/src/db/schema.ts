import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export type RequirementType = 'must' | 'preferred' | 'optional' | 'bonus';
export type CandidateStatus = 'new' | 'shortlisted' | 'rejected';
export type AnalysisStatus = 'pending' | 'success' | 'failed';
export type Verdict = 'met' | 'partial' | 'not_met';

export interface CandidateProfile {
  name: string;
  years_experience: number | null;
  skills: string[];
  education: string | null;
}

const idColumn = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAtColumn = () =>
  integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => new Date());

export const jobs = sqliteTable('jobs', {
  id: idColumn(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  responsibilities: text('responsibilities'),
  additionalConditions: text('additional_conditions'),
  benefits: text('benefits'),
  createdAt: createdAtColumn(),
});

export const candidateAccounts = sqliteTable('candidate_accounts', {
  email: text('email').primaryKey(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  createdAt: createdAtColumn(),
});

export const candidateSessions = sqliteTable('candidate_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  accountEmail: text('account_email')
    .notNull()
    .references(() => candidateAccounts.email, { onDelete: 'cascade' }),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
});

export const hrSessions = sqliteTable(
  'hr_sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    accountEmail: text('account_email').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [index('hr_sessions_expires_at_idx').on(t.expiresAt)],
);

export const requirements = sqliteTable(
  'requirements',
  {
    id: idColumn(),
    jobId: text('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    type: text('type', { enum: ['must', 'preferred', 'optional', 'bonus'] }).notNull(),
    position: integer('position').notNull().default(0),
  },
  (t) => [index('requirements_job_id_idx').on(t.jobId)],
);

export const candidates = sqliteTable(
  'candidates',
  {
    id: idColumn(),
    jobId: text('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    email: text('email').notNull(),
    resumeFileName: text('resume_file_name'),
    resumeStorageKey: text('resume_storage_key'),
    resumeText: text('resume_text'),
    status: text('status', { enum: ['new', 'shortlisted', 'rejected'] })
      .notNull()
      .default('new'),
    analysisStatus: text('analysis_status', { enum: ['pending', 'success', 'failed'] })
      .notNull()
      .default('pending'),
    analysisError: text('analysis_error'),
    analysisAttempts: integer('analysis_attempts').notNull().default(0),
    score: integer('score'),
    summary: text('summary'),
    profile: text('profile', { mode: 'json' }).$type<CandidateProfile | null>(),
    createdAt: createdAtColumn(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .$defaultFn(() => new Date()),
    analyzedAt: integer('analyzed_at', { mode: 'timestamp_ms' }),
  },
  (t) => [
    index('candidates_job_id_idx').on(t.jobId),
    index('candidates_status_idx').on(t.status),
  ],
);

export const requirementAnalyses = sqliteTable(
  'requirement_analyses',
  {
    id: idColumn(),
    candidateId: text('candidate_id')
      .notNull()
      .references(() => candidates.id, { onDelete: 'cascade' }),
    requirementId: text('requirement_id')
      .notNull()
      .references(() => requirements.id, { onDelete: 'cascade' }),
    verdict: text('verdict', { enum: ['met', 'partial', 'not_met'] }).notNull(),
    evidence: text('evidence'),
    createdAt: createdAtColumn(),
  },
  (t) => [index('requirement_analyses_candidate_id_idx').on(t.candidateId)],
);

export type Job = typeof jobs.$inferSelect;
export type Requirement = typeof requirements.$inferSelect;
export type Candidate = typeof candidates.$inferSelect;
export type RequirementAnalysis = typeof requirementAnalyses.$inferSelect;
