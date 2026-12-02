import { boolean, index, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import type { CandidateProfile } from './schema.js';

const idColumn = () => text('id').primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAtColumn = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const jobs = pgTable('jobs', {
  id: idColumn(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  responsibilities: text('responsibilities'),
  additionalConditions: text('additional_conditions'),
  benefits: text('benefits'),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: createdAtColumn(),
});

export const candidateAccounts = pgTable('candidate_accounts', {
  email: text('email').primaryKey(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: createdAtColumn(),
});

export const candidateSessions = pgTable('candidate_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  accountEmail: text('account_email').notNull().references(() => candidateAccounts.email, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const requirements = pgTable('requirements', {
  id: idColumn(),
  jobId: text('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
  text: text('text').notNull(),
  type: text('type', { enum: ['must', 'preferred', 'optional', 'bonus'] }).notNull(),
  position: integer('position').notNull().default(0),
}, (table) => [index('requirements_job_id_idx').on(table.jobId)]);

export const candidates = pgTable('candidates', {
  id: idColumn(),
  jobId: text('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  email: text('email').notNull(),
  resumeFileName: text('resume_file_name'),
  resumeText: text('resume_text'),
  isDemo: boolean('is_demo').notNull().default(false),
  status: text('status', { enum: ['new', 'shortlisted', 'rejected'] }).notNull().default('new'),
  analysisStatus: text('analysis_status', { enum: ['pending', 'success', 'failed'] }).notNull().default('pending'),
  analysisError: text('analysis_error'),
  analysisAttempts: integer('analysis_attempts').notNull().default(0),
  score: integer('score'),
  summary: text('summary'),
  profile: jsonb('profile').$type<CandidateProfile | null>(),
  createdAt: createdAtColumn(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  analyzedAt: timestamp('analyzed_at', { withTimezone: true }),
}, (table) => [
  index('candidates_job_id_idx').on(table.jobId),
  index('candidates_status_idx').on(table.status),
  index('candidates_email_idx').on(table.email),
]);

export const requirementAnalyses = pgTable('requirement_analyses', {
  id: idColumn(),
  candidateId: text('candidate_id').notNull().references(() => candidates.id, { onDelete: 'cascade' }),
  requirementId: text('requirement_id').notNull().references(() => requirements.id, { onDelete: 'cascade' }),
  verdict: text('verdict', { enum: ['met', 'partial', 'not_met'] }).notNull(),
  evidence: text('evidence'),
  createdAt: createdAtColumn(),
}, (table) => [index('requirement_analyses_candidate_id_idx').on(table.candidateId)]);
