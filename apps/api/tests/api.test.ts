import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { candidates } from '../src/db/schema.js';
import { LlmError } from '../src/lib/errors.js';
import type { LlmProvider } from '../src/services/llm/types.js';
import {
  candidateRequest,
  createTestCandidateSession,
  hrRequest,
  makeTestApp,
  readCv,
  TEST_CANDIDATE_EMAIL,
  TEST_CANDIDATE_NAME,
  TEST_HR_EMAIL,
  TEST_HR_PASSWORD,
  waitForAnalysis,
} from './helpers.js';

type App = Awaited<ReturnType<typeof makeTestApp>>['app'];

const jobPayload = {
  title: 'Frontend Developer',
  description: 'Membangun dan memelihara dashboard HRIS internal.',
  responsibilities: 'Membangun fitur dan meninjau pull request.',
  additionalConditions: 'Bersedia bekerja hybrid di Jakarta.',
  benefits: 'Asuransi kesehatan dan tunjangan transportasi.',
  requirements: [
    { text: 'Menguasai TypeScript', type: 'must' },
    { text: 'Terbiasa menggunakan Tailwind CSS', type: 'optional' },
  ],
};

async function createJob(app: App): Promise<string> {
  return createJobWithPayload(app, jobPayload);
}

async function createJobWithPayload(app: App, payload: typeof jobPayload): Promise<string> {
  const res = await hrRequest(app, '/api/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  expect(res.status).toBe(201);
  const body = (await res.json()) as { data: { id: string } };
  return body.data.id;
}

async function apply(
  app: App,
  jobId: string,
  cvFile: string,
  cookie?: string,
): Promise<string> {
  const fd = new FormData();
  fd.set('resume', new File([readCv(cvFile)], cvFile, { type: 'application/pdf' }));

  const res = await candidateRequest(
    app,
    `/api/jobs/${jobId}/apply`,
    { method: 'POST', body: fd },
    cookie,
  );
  expect(res.status).toBe(201);
  const body = (await res.json()) as { data: { id: string } };
  return body.data.id;
}

describe('GET /api/health', () => {
  it('reports the active LLM provider', async () => {
    const { app } = await makeTestApp();
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; llm: string };
    expect(body.ok).toBe(true);
    expect(body.llm).toBe('mock');
  });
});

describe('HR authentication', () => {
  it('requires an authenticated HR session to create jobs', async () => {
    const { app } = await makeTestApp();
    const res = await app.request('/api/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(jobPayload),
    });

    expect(res.status).toBe(401);
  });

  it('authenticates the configured HR account', async () => {
    const { app } = await makeTestApp();
    const login = await app.request('/api/hr-auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: TEST_HR_EMAIL, password: TEST_HR_PASSWORD }),
    });

    expect(login.status).toBe(200);
    const cookie = login.headers.get('set-cookie');
    expect(cookie).toContain('ats_hr_session=');
    const me = await app.request('/api/hr-auth/me', { headers: { cookie: cookie! } });
    expect(me.status).toBe(200);

    const invalidLogin = await app.request('/api/hr-auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: TEST_HR_EMAIL, password: 'wrong-password' }),
    });
    expect(invalidLogin.status).toBe(401);
  });

  it('protects candidate records and original CV downloads', async () => {
    const { app } = await makeTestApp();
    const jobId = await createJob(app);
    const candidateId = await apply(app, jobId, 'fe-01-raka-pratama.pdf');

    const detail = await app.request(`/api/candidates/${candidateId}`);
    const resume = await app.request(`/api/candidates/${candidateId}/resume`);
    const resumePreview = await app.request(
      `/api/candidates/${candidateId}/resume?disposition=inline`,
    );
    expect(detail.status).toBe(401);
    expect(resume.status).toBe(401);
    expect(resumePreview.status).toBe(401);
  });
});

describe('jobs', () => {
  it('only exposes candidate counts to authenticated HR', async () => {
    const { app } = await makeTestApp();
    const jobId = await createJob(app);
    await apply(app, jobId, 'fe-01-raka-pratama.pdf');

    const publicJobs = await app.request('/api/jobs');
    const publicJobsBody = (await publicJobs.json()) as {
      data: Array<{ candidateCount?: number }>;
    };
    expect(publicJobsBody.data[0]?.candidateCount).toBeUndefined();

    const publicJob = await app.request(`/api/jobs/${jobId}`);
    const publicJobBody = (await publicJob.json()) as { data: { candidateCount?: number } };
    expect(publicJobBody.data.candidateCount).toBeUndefined();

    const hrJobs = await hrRequest(app, '/api/jobs');
    const hrJobsBody = (await hrJobs.json()) as { data: Array<{ candidateCount: number }> };
    expect(hrJobsBody.data[0]?.candidateCount).toBe(1);

    const hrJob = await hrRequest(app, `/api/jobs/${jobId}`);
    const hrJobBody = (await hrJob.json()) as { data: { candidateCount: number } };
    expect(hrJobBody.data.candidateCount).toBe(1);
  });

  it('creates a job and returns it with its requirements', async () => {
    const { app } = await makeTestApp();
    const id = await createJob(app);

    const res = await app.request(`/api/jobs/${id}`);
    const body = (await res.json()) as {
      data: {
        title: string;
        responsibilities: string | null;
        additionalConditions: string | null;
        benefits: string | null;
        requirements: unknown[];
      };
    };
    expect(res.status).toBe(200);
    expect(body.data.title).toBe(jobPayload.title);
    expect(body.data.responsibilities).toBe(jobPayload.responsibilities);
    expect(body.data.additionalConditions).toBe(jobPayload.additionalConditions);
    expect(body.data.benefits).toBe(jobPayload.benefits);
    expect(body.data.requirements).toHaveLength(2);
  });

  it('allows creating a job without optional job details', async () => {
    const { app } = await makeTestApp();
    const payload = {
      ...jobPayload,
      responsibilities: undefined,
      additionalConditions: undefined,
      benefits: undefined,
    };
    const res = await hrRequest(app, '/api/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      data: {
        responsibilities: string | null;
        additionalConditions: string | null;
        benefits: string | null;
      };
    };
    expect(body.data.responsibilities).toBeNull();
    expect(body.data.additionalConditions).toBeNull();
    expect(body.data.benefits).toBeNull();
  });

  it('accepts all requirement priorities and maps legacy nice to optional', async () => {
    const { app } = await makeTestApp();
    const res = await hrRequest(app, '/api/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...jobPayload,
        requirements: [
          { text: 'Requirement wajib', type: 'must' },
          { text: 'Requirement diutamakan', type: 'preferred' },
          { text: 'Requirement opsional', type: 'optional' },
          { text: 'Requirement point plus', type: 'bonus' },
          { text: 'Requirement lama nice', type: 'nice' },
        ],
      }),
    });

    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      data: { requirements: Array<{ type: string }> };
    };
    expect(body.data.requirements.map((requirement) => requirement.type)).toEqual([
      'must',
      'preferred',
      'optional',
      'bonus',
      'optional',
    ]);
  });

  it('rejects an invalid payload with the standard error envelope', async () => {
    const { app } = await makeTestApp();
    const res = await hrRequest(app, '/api/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'x', description: 'pendek', requirements: [] }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('validation_error');
  });

  it('returns 404 for an unknown job', async () => {
    const { app } = await makeTestApp();
    const res = await app.request('/api/jobs/tidak-ada');
    expect(res.status).toBe(404);
  });
});

describe('applying with a CV', () => {
  it('requires a candidate session and ignores submitted identity fields', async () => {
    const { app, db } = await makeTestApp();
    const jobId = await createJob(app);

    const unauthenticated = await app.request(`/api/jobs/${jobId}/apply`, {
      method: 'POST',
    });
    expect(unauthenticated.status).toBe(401);

    const fd = new FormData();
    fd.set('name', 'Nama Palsu');
    fd.set('email', 'someone-else@example.com');
    fd.set('resume', new File([readCv('fe-01-raka-pratama.pdf')], 'cv.pdf', { type: 'application/pdf' }));
    const authenticated = await candidateRequest(app, `/api/jobs/${jobId}/apply`, {
      method: 'POST',
      body: fd,
    });
    expect(authenticated.status).toBe(201);
    const body = (await authenticated.json()) as {
      data: { id: string; name: string; email: string };
    };
    expect(body.data).toMatchObject({
      name: TEST_CANDIDATE_NAME,
      email: TEST_CANDIDATE_EMAIL,
    });

    const [storedCandidate] = await db
      .select()
      .from(candidates)
      .where(eq(candidates.id, body.data.id));
    expect(storedCandidate).toMatchObject({
      name: TEST_CANDIDATE_NAME,
      email: TEST_CANDIDATE_EMAIL,
    });
  });

  it('stores the uploaded original PDF for authenticated HR download', async () => {
    const { app } = await makeTestApp();
    const jobId = await createJob(app);
    const candidateId = await apply(app, jobId, 'fe-01-raka-pratama.pdf');

    const response = await hrRequest(app, `/api/candidates/${candidateId}/resume`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(response.headers.get('content-disposition')).toContain('fe-01-raka-pratama.pdf');
    expect(
      Buffer.compare(
        Buffer.from(await response.arrayBuffer()),
        readCv('fe-01-raka-pratama.pdf'),
      ),
    ).toBe(0);
  });

  it('serves the original PDF inline for HR preview', async () => {
    const { app } = await makeTestApp();
    const jobId = await createJob(app);
    const candidateId = await apply(app, jobId, 'fe-01-raka-pratama.pdf');

    const response = await hrRequest(
      app,
      `/api/candidates/${candidateId}/resume?disposition=inline`,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(response.headers.get('content-disposition')).toMatch(/^inline;/);
    expect(
      Buffer.compare(
        Buffer.from(await response.arrayBuffer()),
        readCv('fe-01-raka-pratama.pdf'),
      ),
    ).toBe(0);
  });

  it('accepts a PDF and exposes the analysis result to HR', async () => {
    const { app } = await makeTestApp();
    const jobId = await createJob(app);
    const candidateId = await apply(app, jobId, 'fe-01-raka-pratama.pdf');

    const detail = await waitForAnalysis(app, candidateId);

    expect(detail.analysisStatus).toBe('success');
    expect(typeof detail.score).toBe('number');
    expect(detail.profile).toBeTruthy();
    expect(detail.requirements).toHaveLength(2);
    expect(detail.requirements[0]).toHaveProperty('verdict');
    expect(detail.requirements[0]).toHaveProperty('evidence');

    const reanalyze = await hrRequest(app, `/api/candidates/${candidateId}/reanalyze`, { method: 'POST' });
    expect(reanalyze.status).toBe(409);
  });

  it('rejects a non-PDF upload with 415', async () => {
    const { app } = await makeTestApp();
    const jobId = await createJob(app);
    const fd = new FormData();
    fd.set('name', 'Bukan Pdf');
    fd.set('email', 'bukan.pdf@example.com');
    fd.set('resume', new File([new TextEncoder().encode('halo')], 'cv.txt', { type: 'text/plain' }));

    const res = await candidateRequest(app, `/api/jobs/${jobId}/apply`, { method: 'POST', body: fd });
    expect(res.status).toBe(415);
  });

  it('rejects a submission without a file', async () => {
    const { app } = await makeTestApp();
    const jobId = await createJob(app);
    const fd = new FormData();
    fd.set('name', 'Tanpa File');
    fd.set('email', 'tanpa.file@example.com');

    const res = await candidateRequest(app, `/api/jobs/${jobId}/apply`, { method: 'POST', body: fd });
    expect(res.status).toBe(400);
  });

  it('does not use form identity fields as candidate identity', async () => {
    const { app } = await makeTestApp();
    const jobId = await createJob(app);
    const fd = new FormData();
    fd.set('name', 'Nama Palsu');
    fd.set('email', 'bukan-email');
    fd.set('resume', new File([readCv('fe-01-raka-pratama.pdf')], 'cv.pdf', { type: 'application/pdf' }));

    const res = await candidateRequest(app, `/api/jobs/${jobId}/apply`, { method: 'POST', body: fd });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { data: { name: string; email: string } };
    expect(body.data).toMatchObject({
      name: TEST_CANDIDATE_NAME,
      email: TEST_CANDIDATE_EMAIL,
    });
  });

  it('returns 404 when applying to an unknown job', async () => {
    const { app } = await makeTestApp();
    const fd = new FormData();
    fd.set('name', 'Raka Pratama');
    fd.set('email', 'raka@example.com');
    fd.set('resume', new File([readCv('fe-01-raka-pratama.pdf')], 'cv.pdf', { type: 'application/pdf' }));

    const res = await candidateRequest(app, '/api/jobs/tidak-ada/apply', { method: 'POST', body: fd });
    expect(res.status).toBe(404);
  });
});

describe('HR review of candidates', () => {
  it('recommends rejection after three unmet must requirements without changing HR status', async () => {
    const failingMustLlm: LlmProvider = {
      name: 'test',
      async generate(input) {
        return {
          profile: { name: 'Raka Pratama', years_experience: null, skills: [], education: null },
          requirements: input.job.requirements.map((requirement) => ({
            index: requirement.index,
            requirement: requirement.text,
            verdict: 'not_met',
            evidence: '',
          })),
          summary: 'Tiga kriteria wajib tidak terpenuhi.',
          score: 0,
        };
      },
    };
    const { app } = await makeTestApp({ llm: failingMustLlm });
    const jobId = await createJobWithPayload(app, {
      ...jobPayload,
      requirements: [
        { text: 'Requirement wajib satu', type: 'must' },
        { text: 'Requirement wajib dua', type: 'must' },
        { text: 'Requirement wajib tiga', type: 'must' },
      ],
    });
    const candidateId = await apply(app, jobId, 'fe-01-raka-pratama.pdf');
    await waitForAnalysis(app, candidateId);

    const listResponse = await hrRequest(app, `/api/jobs/${jobId}/candidates`);
    const listBody = (await listResponse.json()) as {
      data: Array<{ id: string; status: string; aiRejectRecommendation: boolean }>;
    };
    expect(listBody.data[0]?.aiRejectRecommendation).toBe(true);
    expect(listBody.data[0]?.status).toBe('new');

    const detailResponse = await hrRequest(app, `/api/candidates/${candidateId}`);
    const detailBody = (await detailResponse.json()) as {
      data: { aiRejectRecommendation: boolean; notMetMustRequirementCount: number; status: string };
    };
    expect(detailBody.data.aiRejectRecommendation).toBe(true);
    expect(detailBody.data.notMetMustRequirementCount).toBe(3);
    expect(detailBody.data.status).toBe('new');
  });

  it('sorts candidates by score (best first) and filters by status', async () => {
    const { app, db } = await makeTestApp();
    const jobId = await createJob(app);
    const secondCandidateCookie = await createTestCandidateSession(
      db,
      'sinta@example.com',
      'Sinta Maharani',
      'test-sinta-session-token',
    );
    const first = await apply(app, jobId, 'fe-01-raka-pratama.pdf');
    const second = await apply(app, jobId, 'fe-02-sinta-maharani.pdf', secondCandidateCookie);
    await waitForAnalysis(app, first);
    await waitForAnalysis(app, second);

    const res = await hrRequest(app, `/api/jobs/${jobId}/candidates`);
    const body = (await res.json()) as { data: Array<{ score: number | null; status: string }> };
    expect(body.data).toHaveLength(2);
    const scores = body.data.map((c) => c.score ?? -1);
    expect(scores[0]!).toBeGreaterThanOrEqual(scores[1]!);

    const filtered = await hrRequest(app, `/api/jobs/${jobId}/candidates?status=shortlisted`);
    const filteredBody = (await filtered.json()) as { data: unknown[] };
    expect(filteredBody.data).toHaveLength(0);
  });

  it('updates a candidate status and rejects an invalid value', async () => {
    const { app } = await makeTestApp();
    const jobId = await createJob(app);
    const candidateId = await apply(app, jobId, 'fe-01-raka-pratama.pdf');

    const ok = await hrRequest(app, `/api/candidates/${candidateId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'shortlisted' }),
    });
    expect(ok.status).toBe(200);

    const bad = await hrRequest(app, `/api/candidates/${candidateId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'mungkin' }),
    });
    expect(bad.status).toBe(400);
  });

  it('returns 404 for an unknown candidate', async () => {
    const { app } = await makeTestApp();
    const res = await hrRequest(app, '/api/candidates/tidak-ada');
    expect(res.status).toBe(404);
  });

  it('returns 404 for an unknown route', async () => {
    const { app } = await makeTestApp();
    const res = await app.request('/api/tidak-ada');
    expect(res.status).toBe(404);
  });
});

describe('LLM failures', () => {
  const failing: LlmProvider = {
    name: 'failing',
    async generate() {
      throw new LlmError('provider down', { retryable: false, code: 'provider_unavailable' });
    },
  };

  it('records a failed analysis without crashing and allows a re-run', async () => {
    const { app } = await makeTestApp({ llm: failing, maxRetries: 0 });
    const jobId = await createJob(app);
    const candidateId = await apply(app, jobId, 'fe-01-raka-pratama.pdf');

    const failed = await waitForAnalysis(app, candidateId);
    expect(failed.analysisStatus).toBe('failed');
    expect(failed.analysisError).toBeTruthy();

    // The API must stay responsive after a failure.
    const list = await hrRequest(app, `/api/jobs/${jobId}/candidates`);
    expect(list.status).toBe(200);

    const reanalyze = await hrRequest(app, `/api/candidates/${candidateId}/reanalyze`, { method: 'POST' });
    expect(reanalyze.status).toBe(202);

    const after = await waitForAnalysis(app, candidateId);
    expect(after.analysisStatus).toBe('failed');
    expect(after.analysisAttempts).toBeGreaterThanOrEqual(2);
  });
});
