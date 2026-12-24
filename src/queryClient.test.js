import { describe, expect, it } from 'vitest';
import { shouldRetry } from './queryClient.js';

const failure = (status) => Object.assign(new Error('failed'), { status });

describe('shouldRetry', () => {
  it('retries network and server errors at most twice', () => {
    expect(shouldRetry(0, failure(0))).toBe(true);
    expect(shouldRetry(1, failure(503))).toBe(true);
    expect(shouldRetry(2, failure(500))).toBe(false);
  });

  it('never retries client errors or errors without a status', () => {
    expect(shouldRetry(0, failure(400))).toBe(false);
    expect(shouldRetry(0, failure(404))).toBe(false);
    expect(shouldRetry(0, new Error('bug'))).toBe(false);
  });
});
