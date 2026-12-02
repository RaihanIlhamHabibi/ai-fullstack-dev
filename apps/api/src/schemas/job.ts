import { z } from 'zod';

export const requirementTypeSchema = z.preprocess(
  (value) => (value === 'nice' ? 'optional' : value),
  z.enum(['must', 'preferred', 'optional', 'bonus']),
);
export const candidateStatusSchema = z.enum(['new', 'shortlisted', 'rejected']);

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Format email tidak valid');

export const createJobSchema = z.object({
  title: z.string().trim().min(3, 'Judul minimal 3 karakter').max(200),
  description: z.string().trim().min(10, 'Deskripsi minimal 10 karakter').max(5000),
  responsibilities: z.string().trim().max(5000).nullable().optional(),
  additionalConditions: z.string().trim().max(3000).nullable().optional(),
  benefits: z.string().trim().max(3000).nullable().optional(),
  requirements: z
    .array(
      z.object({
        text: z.string().trim().min(3, 'Requirement minimal 3 karakter').max(500),
        type: requirementTypeSchema,
      }),
    )
    .min(1, 'Minimal satu requirement')
    .max(50, 'Maksimal 50 requirement'),
});

export const applyFormSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(120),
  email: emailSchema,
});

export const updateStatusSchema = z.object({
  status: candidateStatusSchema,
});

export const listCandidatesQuerySchema = z.object({
  status: candidateStatusSchema.optional(),
});

export const idParamSchema = z.object({ id: z.string().min(1).max(64) });

export type CreateJobInput = z.infer<typeof createJobSchema>;
export type ApplyFormInput = z.infer<typeof applyFormSchema>;
