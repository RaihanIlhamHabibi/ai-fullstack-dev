/** Error thrown for expected, user-facing API failures (mapped to an HTTP status). */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(message: string, options: { status?: number; code?: string; details?: unknown } = {}) {
    super(message);
    this.name = 'AppError';
    this.status = options.status ?? 400;
    this.code = options.code ?? 'bad_request';
    this.details = options.details;
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Data tidak ditemukan') {
    super(message, { status: 404, code: 'not_found' });
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Operasi tidak dapat dilakukan pada status saat ini') {
    super(message, { status: 409, code: 'conflict' });
    this.name = 'ConflictError';
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Input tidak valid', details?: unknown) {
    super(message, { status: 400, code: 'validation_error', details });
    this.name = 'ValidationError';
  }
}

export class UnsupportedFileError extends AppError {
  constructor(message = 'File tidak didukung') {
    super(message, { status: 415, code: 'unsupported_file' });
    this.name = 'UnsupportedFileError';
  }
}

/**
 * Error raised by the LLM layer. `retryable` tells the retry loop whether a new
 * attempt could plausibly succeed (timeouts, 429 rate limits, 5xx, invalid JSON).
 */
export class LlmError extends Error {
  readonly retryable: boolean;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    message: string,
    options: { retryable: boolean; code: string; details?: unknown; cause?: unknown },
  ) {
    super(message);
    this.name = 'LlmError';
    this.retryable = options.retryable;
    this.code = options.code;
    this.details = options.details;
    if (options.cause !== undefined) this.cause = options.cause;
  }
}

/** Normalise any thrown value into an LlmError so the retry loop can reason about it. */
export function toLlmError(error: unknown): LlmError {
  if (error instanceof LlmError) return error;

  if (error instanceof Error) {
    // fetch() aborts (timeout) surface as an AbortError DOMException.
    if (error.name === 'AbortError' || error.name === 'TimeoutError') {
      return new LlmError('Permintaan ke LLM melewati batas waktu', {
        retryable: true,
        code: 'timeout',
        cause: error,
      });
    }
    // Network-level failures are usually transient.
    return new LlmError(error.message || 'Gagal menghubungi layanan LLM', {
      retryable: true,
      code: 'network_error',
      cause: error,
    });
  }

  return new LlmError('Terjadi kesalahan tidak dikenal saat memanggil LLM', {
    retryable: false,
    code: 'unknown_error',
    details: error,
  });
}
