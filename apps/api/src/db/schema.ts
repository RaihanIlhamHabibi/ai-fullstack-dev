import { index, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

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
  timestamp('created_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow();

export const jobs = pgTable('jobs', {
  id: idColumn(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  responsibilities: text('responsibilities'),
  additionalConditions: text('additional_conditions'),
  benefits: text('benefits'),
  createdAt: createdAtColumn(),
});

export const candidateAccounts = pgTable('candidate_accounts', {
  email: text('email').primaryKey(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  createdAt: createdAtColumn(),
});

export const candidateSessions = pgTable('candidate_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  accountEmail: text('account_email')
    .notNull()
    .references(() => candidateAccounts.email, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
});

export const hrSessions = pgTable(
  'hr_sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    accountEmail: text('account_email').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (table) => [index('hr_sessions_expires_at_idx').on(table.expiresAt)],
);

export const requirements = pgTable(
  'requirements',
  {
    id: idColumn(),
    jobId: text('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    type: text('type').$type<RequirementType>().notNull(),
    position: integer('position').notNull().default(0),
  },
  (table) => [index('requirements_job_id_idx').on(table.jobId)],
);

export const candidates = pgTable(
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
    status: text('status').$type<CandidateStatus>().notNull().default('new'),
    analysisStatus: text('analysis_status')
      .$type<AnalysisStatus>()
      .notNull()
      .default('pending'),
    analysisError: text('analysis_error'),
    analysisAttempts: integer('analysis_attempts').notNull().default(0),
    score: integer('score'),
    summary: text('summary'),
    profile: jsonb('profile').$type<CandidateProfile | null>(),
    createdAt: createdAtColumn(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    analyzedAt: timestamp('analyzed_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    index('candidates_job_id_idx').on(table.jobId),
    index('candidates_status_idx').on(table.status),
  ],
);

export const requirementAnalyses = pgTable(
  'requirement_analyses',
  {
    id: idColumn(),
    candidateId: text('candidate_id')
      .notNull()
      .references(() => candidates.id, { onDelete: 'cascade' }),
    requirementId: text('requirement_id')
      .notNull()
      .references(() => requirements.id, { onDelete: 'cascade' }),
    verdict: text('verdict').$type<Verdict>().notNull(),
    evidence: text('evidence'),
    createdAt: createdAtColumn(),
  },
  (table) => [index('requirement_analyses_candidate_id_idx').on(table.candidateId)],
);

export type Job = typeof jobs.$inferSelect;
export type Requirement = typeof requirements.$inferSelect;
export type Candidate = typeof candidates.$inferSelect;
export type RequirementAnalysis = typeof requirementAnalyses.$inferSelect;
