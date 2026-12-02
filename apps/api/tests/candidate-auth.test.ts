import { describe, expect, it } from 'vitest';
import { candidateAccounts, candidates, jobs } from '../src/db/schema.js';
import { hashPassword } from '../src/services/auth/password.js';
import { makeTestApp } from './helpers.js';

describe('candidate demo login', () => {
  it('lets a candidate see only application status, not HR analysis data', async () => {
    const { app, db } = makeTestApp();
    const email = 'sinta.maharani@example.com';
    db.insert(jobs)
      .values({ id: 'fe-dev', title: 'Frontend Developer', description: 'Deskripsi lowongan.' })
      .run();
    db.insert(candidates)
      .values({
        id: 'application-1',
        jobId: 'fe-dev',
        name: 'Sinta Maharani',
        email,
        status: 'rejected',
        analysisStatus: 'success',
        score: 12,
        summary: 'Data analisis HR yang tidak boleh ditampilkan.',
      })
      .run();
    db.insert(candidates)
      .values({
        id: 'other-application',
        jobId: 'fe-dev',
        name: 'Raka Pratama',
        email: 'raka.pratama@example.com',
        status: 'shortlisted',
      })
      .run();
    db.insert(candidateAccounts)
      .values({ email, name: 'Sinta Maharani', passwordHash: hashPassword('sinta') })
      .run();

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

  it('blocks demo accounts and existing demo sessions in production', async () => {
    const previous = process.env.NODE_ENV;
    try {
      const { app, db } = makeTestApp();
      db.insert(candidateAccounts).values({
        email: 'demo@example.com', name: 'Demo User', passwordHash: hashPassword('demo'),
      }).run();
      const login = () => app.request('/api/candidate-auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'demo@example.com', password: 'demo' }),
      });
      const existingSession = await login();
      expect(existingSession.status).toBe(200);
      const cookie = existingSession.headers.get('set-cookie')!.split(';', 1)[0]!;
      process.env.NODE_ENV = 'production';
      expect((await login()).status).toBe(401);
      expect((await app.request('/api/candidate-auth/me', { headers: { cookie } })).status).toBe(401);
    } finally {
      process.env.NODE_ENV = previous;
    }
  });

  it('limits repeated login attempts for the same account', async () => {
    const { app } = makeTestApp();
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
    const { app, db } = makeTestApp();
    const email = 'raka.pratama@example.com';
    db.insert(candidateAccounts)
      .values({ email, name: 'Raka Pratama', passwordHash: hashPassword('raka') })
      .run();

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
