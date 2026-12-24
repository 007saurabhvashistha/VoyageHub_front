import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useLatestRequest } from './useLatestRequest.js';

describe('useLatestRequest', () => {
  it('marks older requests stale once a newer one starts', () => {
    const { result, rerender } = renderHook(() => useLatestRequest());
    const first = result.current();
    expect(first()).toBe(true);
    rerender();
    const second = result.current();
    expect(first()).toBe(false);
    expect(second()).toBe(true);
  });
});
