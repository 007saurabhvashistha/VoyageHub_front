import { useQuery } from '@tanstack/react-query';
import { getReferenceData } from './api.js';
import { queryClient } from './queryClient.js';

/** Reference data rarely changes: fetch once per session and keep it. A failed load is retried on next use. */
export const referenceDataQuery = {
  queryKey: ['referenceData'],
  queryFn: () => getReferenceData(),
  staleTime: Infinity,
  gcTime: Infinity,
};

export function loadReferenceData() {
  return queryClient.fetchQuery(referenceDataQuery);
}

export function useReferenceData() {
  const { data, error } = useQuery(referenceDataQuery);
  return { data: data ?? null, error: error?.message ?? '' };
}

export function labelFor(options, value) {
  return options?.find((option) => option.value === value)?.label ?? value;
}
