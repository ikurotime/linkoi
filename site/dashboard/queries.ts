import { useQuery } from '@tanstack/react-query';
import { ApiError, getKeys, getUsage } from './api';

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
