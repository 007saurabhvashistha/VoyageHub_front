import { QueryClient } from '@tanstack/react-query';

const MAX_RETRIES = 2;

/** Retry only transient failures: network errors (status 0) and server errors (5xx). Never 4xx. */
export function shouldRetry(failureCount, error) {
  const status = error?.status;
  const transient = status === 0 || (typeof status === 'number' && status >= 500);
  return transient && failureCount < MAX_RETRIES;
}

export function createQueryClient(overrides = {}) {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        refetchOnWindowFocus: false,
        staleTime: 30000,
        ...overrides.queries,
      },
      mutations: { retry: false, ...overrides.mutations },
    },
  });
}

export const queryClient = createQueryClient();
