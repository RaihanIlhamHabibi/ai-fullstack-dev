import type { Context } from 'hono';

/**
 * Shared `@hono/zod-validator` hook that returns the API's standard error
 * envelope instead of the library default.
 */
export function zodErrorHook(message: string) {
  // `result` is intentionally loosely typed to stay compatible across
  // @hono/zod-validator generics.
  return (result: { success: boolean; error?: { issues?: unknown[] } }, c: Context) => {
    if (result.success) return;
    return c.json(
      {
        error: {
          message,
          code: 'validation_error',
          details: result.error?.issues ?? [],
        },
      },
      400,
    );
  };
}
