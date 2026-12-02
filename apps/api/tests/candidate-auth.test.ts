import { describe, expect, it } from 'vitest';
import { candidateAccounts, candidates, jobs } from '../src/db/schema.js';
import { hashPassword } from '../src/services/auth/password.js';
import { makeTestApp } from './helpers.js';

describe('candidate demo login', () => {
  it('lets a candidate see only application status, not HR analysis data', async () => {
    const { app, db } = await makeTestApp();
    const email = 'sinta.maharani@example.com';
    await db.insert(jobs)
      .values({ id: 'fe-dev', title: 'Frontend Developer', description: 'Deskripsi lowongan.' });
    await db.insert(candidates)
      .values({
        id: 'application-1',
        jobId: 'fe-dev',
        name: 'Sinta Maharani',
        email,
        status: 'rejected',
        analysisStatus: 'success',
        score: 12,
        summary: 'Data analisis HR yang tidak boleh ditampilkan.',
      });
    await db.insert(candidates)
      .values({
        id: 'other-application',
        jobId: 'fe-dev',
        name: 'Raka Pratama',
        email: 'raka.pratama@example.com',
        status: 'shortlisted',
      });
    await db.insert(candidateAccounts)
      .values({ email, name: 'Sinta Maharani', passwordHash: hashPassword('sinta') });

    const login = await app.request('/api/candidate-auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'sinta' }),
    });
    expect(login.status).toBe(200);
    const cookie = login.headers.get('set-cookie')?.split(';', 1)[0];
    expect(cookie).toMatch(/^ats_candidate_session=/);

    const me = await app.request('/api/candidate-auth/me', {
      headers: { cookie: cookie! },
    });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ data: { email, name: 'Sinta Maharani' } });

    const response = await app.request('/api/candidate-auth/applications', {
      headers: { cookie: cookie! },
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: {
        candidate: { email: string };
        applications: Array<{ status: string; jobTitle: string }>;
      };
    };
    expect(body.data.candidate.email).toBe(email);
    expect(body.data.applications).toEqual([
      expect.objectContaining({ status: 'rejected', jobTitle: 'Frontend Developer' }),
    ]);
    expect(JSON.stringify(body)).not.toContain('score');
    expect(JSON.stringify(body)).not.toContain('analisis HR');

    const logout = await app.request('/api/candidate-auth/logout', {
      method: 'POST',
      headers: { cookie: cookie! },
    });
    expect(logout.status).toBe(200);

    const afterLogout = await app.request('/api/candidate-auth/applications', {
      headers: { cookie: cookie! },
    });
    expect(afterLogout.status).toBe(401);
  });

  it('keeps demo accounts away from real applications and jobs', async () => {
    const { app, db } = await makeTestApp();
    const email = 'demo@example.com';
    await db.insert(candidateAccounts).values({ email, name: 'Demo', passwordHash: hashPassword('demo'), isDemo: true });
    await db.insert(jobs).values([
      { id: 'demo-job', title: 'Demo', description: 'Demo', isDemo: true },
      { id: 'real-job', title: 'Real', description: 'Real', isDemo: false },
    ]);
    await db.insert(candidates).values([
      { id: 'demo-application', jobId: 'demo-job', name: 'Demo', email, isDemo: true },
      { id: 'real-application', jobId: 'real-job', name: 'Demo', email, isDemo: false },
    ]);
    const login = await app.request('/api/candidate-auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'demo' }),
    });
    expect(login.status).toBe(200);
    const cookie = login.headers.get('set-cookie')!.split(';', 1)[0]!;
    const list = await app.request('/api/candidate-auth/applications', { headers: { cookie } });
    const body = await list.json() as { data: { applications: Array<{ id: string }> } };
    expect(body.data.applications.map((row) => row.id)).toEqual(['demo-application']);
    const blocked = await app.request('/api/jobs/real-job/apply', { method: 'POST', headers: { cookie }, body: new FormData() });
    expect(blocked.status).toBe(404);
  });

  it('allows explicitly marked demo accounts and existing sessions in production', async () => {
    const previous = process.env.NODE_ENV;
    try {
      const { app, db } = await makeTestApp();
      await db.insert(candidateAccounts).values({
        email: 'demo@example.com', name: 'Demo User', passwordHash: hashPassword('demo'), isDemo: true,
      });
      const login = () => app.request('/api/candidate-auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'demo@example.com', password: 'demo' }),
      });
      const existingSession = await login();
      expect(existingSession.status).toBe(200);
      const cookie = existingSession.headers.get('set-cookie')!.split(';', 1)[0]!;
      process.env.NODE_ENV = 'production';
      expect((await login()).status).toBe(200);
      expect((await app.request('/api/candidate-auth/me', { headers: { cookie } })).status).toBe(200);
    } finally {
      process.env.NODE_ENV = previous;
    }
  });

  it('continues blocking unmarked example accounts and their existing sessions in production', async () => {
    const previous = process.env.NODE_ENV;
    try {
      const { app, db } = await makeTestApp();
      await db.insert(candidateAccounts).values({ email: 'unmarked@example.com', name: 'Unmarked', passwordHash: hashPassword('test') });
      const login = () => app.request('/api/candidate-auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'unmarked@example.com', password: 'test' }),
      });
      const session = await login();
      const cookie = session.headers.get('set-cookie')!.split(';', 1)[0]!;
      process.env.NODE_ENV = 'production';
      expect((await login()).status).toBe(401);
      expect((await app.request('/api/candidate-auth/me', { headers: { cookie } })).status).toBe(401);
    } finally {
      process.env.NODE_ENV = previous;
    }
  });

  it('limits repeated login attempts for the same account', async () => {
    const { app } = await makeTestApp();
    for (let attempt = 0; attempt < 5; attempt++) {
      const response = await app.request('/api/candidate-auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'unknown@example.com', password: 'wrong-password' }),
      });
      expect(response.status).toBe(401);
    }
    const blocked = await app.request('/api/candidate-auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'unknown@example.com', password: 'wrong-password' }),
    });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('900');
  });

  it('rejects invalid credentials and unauthenticated status requests', async () => {
    const { app, db } = await makeTestApp();
    const email = 'raka.pratama@example.com';
    await db.insert(candidateAccounts)
      .values({ email, name: 'Raka Pratama', passwordHash: hashPassword('raka') });

    const login = await app.request('/api/candidate-auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'wrong-password' }),
    });
    expect(login.status).toBe(401);

    const applications = await app.request('/api/candidate-auth/applications');
    expect(applications.status).toBe(401);
  });
});
