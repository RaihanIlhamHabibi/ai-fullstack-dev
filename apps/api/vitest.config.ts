import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // LLM calls are mocked in tests; keep this low so tests stay fast.
    testTimeout: 10_000,
  },
});
