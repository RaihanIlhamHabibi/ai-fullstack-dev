import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { importDemo } from '../src/db/demo-import.js';
import { candidateAccounts, candidates, jobs, requirementAnalyses, requirements } from '../src/db/schema.js';
import { verifyPassword } from '../src/services/auth/password.js';
import { datasetDir, makeTestApp } from './helpers.js';

describe('demo import', () => {
  it('imports complete results and is idempotent without resetting passwords', async () => {
    const { db } = await makeTestApp();
    await importDemo(db, datasetDir);
    const accounts = await db.select().from(candidateAccounts);
    expect(accounts).toHaveLength(8);
    for (const account of accounts) {
      expect(account.isDemo).toBe(true);
      expect(await verifyPassword(account.name.split(' ')[0]!.toLowerCase(), account.passwordHash)).toBe(true);
    }
    const hashes = accounts.map((account) => account.passwordHash).sort();
    await importDemo(db, datasetDir);
    expect((await db.select().from(candidateAccounts)).map((account) => account.passwordHash).sort()).toEqual(hashes);
    expect(await db.select().from(jobs)).toHaveLength(2);
    expect(await db.select().from(requirements)).toHaveLength(12);
    expect(await db.select().from(candidates)).toHaveLength(8);
    expect(await db.select().from(requirementAnalyses)).toHaveLength(48);
  });

  it('rolls back everything when an existing real account conflicts', async () => {
    const { db } = await makeTestApp();
    await db.insert(candidateAccounts).values({ email: 'raka.pratama@example.com', name: 'Existing', passwordHash: 'existing', isDemo: false });
    await expect(importDemo(db, datasetDir)).rejects.toThrow('Konflik akun');
    expect(await db.select().from(jobs)).toHaveLength(0);
    expect(await db.select().from(candidates)).toHaveLength(0);
    const [account] = await db.select().from(candidateAccounts).where(eq(candidateAccounts.email, 'raka.pratama@example.com'));
    expect(account?.passwordHash).toBe('existing');
  });
});
