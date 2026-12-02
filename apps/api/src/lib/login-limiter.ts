const WINDOW_MS = 15 * 60 * 1000;
const ACCOUNT_LIMIT = 5;
const GLOBAL_LIMIT = 100;
const MAX_ACCOUNTS = 10_000;

export function createLoginLimiter() {
  const accounts = new Map<string, { count: number; resetAt: number }>();
  let global = { count: 0, resetAt: Date.now() + WINDOW_MS };
  let activeVerifications = 0;

  function check(email: string): boolean {
    const now = Date.now();
    if (global.resetAt <= now) global = { count: 0, resetAt: now + WINDOW_MS };
    global.count++;
    if (global.count > GLOBAL_LIMIT) return false;

    let entry = accounts.get(email);
    if (!entry || entry.resetAt <= now) {
      if (accounts.size >= MAX_ACCOUNTS) {
        for (const [key, value] of accounts) {
          if (value.resetAt <= now) accounts.delete(key);
        }
        if (accounts.size >= MAX_ACCOUNTS) return false;
      }
      entry = { count: 0, resetAt: now + WINDOW_MS };
      accounts.set(email, entry);
    }
    entry.count++;
    return entry.count <= ACCOUNT_LIMIT;
  }

  function acquire(): boolean {
    if (activeVerifications >= 4) return false;
    activeVerifications++;
    return true;
  }

  return { check, acquire, release: () => { activeVerifications--; } };
}
