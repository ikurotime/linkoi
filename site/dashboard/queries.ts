import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ApiError, getEvents, getKeys, getUsage, getUsageSeries, type StatusClass } from './api';

function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && [401, 403, 429].includes(error.status)) return false;
  return failureCount < 1;
}

export function toApiError(error: Error | null): ApiError | null {
  if (!error) return null;
  return error instanceof ApiError ? error : new ApiError(error.message, 500, null, null);
}

export function useKeysQuery() {
  return useQuery({
    queryKey: ['keys'],
    queryFn: ({ signal }) => getKeys(signal),
    retry: shouldRetry,
    staleTime: 30_000,
  });
}

export function useUsageQuery() {
  return useQuery({
    queryKey: ['usage'],
    queryFn: ({ signal }) => getUsage(signal),
    retry: shouldRetry,
    staleTime: 30_000,
  });
}

export function useUsageSeriesQuery(days: number) {
  return useQuery({
    queryKey: ['usage-series', days],
    queryFn: ({ signal }) => getUsageSeries(days, signal),
    retry: shouldRetry,
    staleTime: 30_000,
  });
}

export function useEventsQuery(filters: { statusClass?: StatusClass; keyId?: string }) {
  return useInfiniteQuery({
    queryKey: ['events', filters.statusClass ?? 'all', filters.keyId ?? 'all'],
    queryFn: ({ signal, pageParam }) =>
      getEvents({ limit: 50, before: pageParam, statusClass: filters.statusClass, keyId: filters.keyId }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) =>
      lastPage.events.length === 50 ? lastPage.events[lastPage.events.length - 1]?.created_at : undefined,
    retry: shouldRetry,
    staleTime: 10_000,
  });
}
