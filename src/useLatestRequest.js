import { useCallback, useRef } from 'react';

/**
 * Guards against out-of-order responses: call begin() when a request starts and check
 * isCurrent() before applying its result. A newer begin() makes older requests stale,
 * so a slow earlier response can never overwrite newer data (role switch, filter, search).
 */
export function useLatestRequest() {
  const sequence = useRef(0);
  return useCallback(() => {
    const id = ++sequence.current;
    return () => id === sequence.current;
  }, []);
}
