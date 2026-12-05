// retry.ts
/**
 * Retries an async operation when it fails with a transient error
 * (e.g., AI provider 429/5xx "high demand" or "overloaded" responses),
 * using exponential backoff with jitter.
 */

const RETRYABLE_STATUS_CODES = [429, 500, 502, 503, 504];

export function isRetryableError(err: unknown): boolean {
  const anyErr = err as {status?: number; code?: number; message?: string} | null;
  if (anyErr && typeof anyErr === 'object') {
    if (typeof anyErr.status === 'number' && RETRYABLE_STATUS_CODES.includes(anyErr.status)) {
      return true;
    }
    if (typeof anyErr.code === 'number' && RETRYABLE_STATUS_CODES.includes(anyErr.code)) {
      return true;
    }
  }
  const message = anyErr?.message ?? '';
  if (RETRYABLE_STATUS_CODES.some(status => message.includes(`[${status}`))) {
    return true;
  }
  return /overloaded|high demand|try again later|rate.?limit/i.test(message)
    || isNetworkError(err);
}

/** Network-level failures (no HTTP status at all): e.g. "fetch failed",
 *  ECONNRESET, ETIMEDOUT, ENOTFOUND — usually transient connectivity blips. */
function isNetworkError(err: unknown): boolean {
  const anyErr = err as {cause?: {code?: string; message?: string}; message?: string} | null;
  const causeCode = anyErr?.cause?.code ?? '';
  if (['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'ECONNABORTED', 'EAI_AGAIN', 'EPIPE'].includes(causeCode)) {
    return true;
  }
  const text = `${anyErr?.message ?? ''} ${anyErr?.cause?.message ?? ''}`;
  return /fetch failed|network|socket|ECONNRESET|ETIMEDOUT|ENOTFOUND/i.test(text);
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  {attempts = 3, baseDelayMs = 1000, timeoutMs = 30000}: {attempts?: number; baseDelayMs?: number; timeoutMs?: number} = {},
): Promise<T> {
  return withRetryModels([null], fn, {attempts, baseDelayMs, timeoutMs});
}

/**
 * Runs `fn` with retries, rotating through `models` on retryable failures:
 * if the primary model is overloaded (503/429), the very next attempt uses
 * the fallback model instead of hammering the same endpoint.
 */
export async function withRetryModels<T>(
  models: (string | null)[],
  fn: (model: string | null) => Promise<T>,
  {attempts = 4, baseDelayMs = 1000, timeoutMs = 30000}: {attempts?: number; baseDelayMs?: number; timeoutMs?: number} = {},
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const model = models[attempt % models.length];
    try {
      return await withTimeout(fn(model), timeoutMs);
    } catch (err) {
      lastError = err;
      if (attempt === attempts - 1 || !isRetryableError(err)) {
        throw err;
      }
      const delayMs = baseDelayMs * 2 ** attempt + Math.random() * 500;
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

/** Rejects if an attempt takes longer than timeoutMs, so a hung connection
 *  can't stall the whole retry loop indefinitely. */
function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  if (!timeoutMs) return promise;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(Object.assign(new Error('Request timed out'), {status: 504}));
    }, timeoutMs);
    promise.then(
      value => { clearTimeout(timer); resolve(value); },
      err => { clearTimeout(timer); reject(err); },
    );
  });
}
