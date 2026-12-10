import { config } from './config';
import { errorDetails, log } from './logger';
import { supabase } from './supabase';

export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
  requests_total: number;
}

export interface KeyList {
  keys: ApiKey[];
}

export interface Usage {
  month_requests: number;
  monthly_limit: number;
  minute_limit: number;
  month_start: string;
}

export interface CreatedKey {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  key: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly requestId: string | null;
  readonly retryAfter: number | null;

  constructor(message: string, status: number, requestId: string | null, retryAfter: number | null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.requestId = requestId;
    this.retryAfter = retryAfter;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function requestSignal(signal?: AbortSignal): { signal: AbortSignal; timedOut: () => boolean; cleanup: () => void } {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, config.requestTimeoutMs);
  const abort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', abort, { once: true });
  }
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
    },
  };
}

async function request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new ApiError('Please sign in again.', 401, null, null);

  const clientRequestId = crypto.randomUUID();
  const timeout = requestSignal(signal);
  try {
    const response = await fetch(`${config.accountsUrl}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${data.session.access_token}`,
        apikey: config.supabasePublishableKey,
        'content-type': 'application/json',
        'x-client-request-id': clientRequestId,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: timeout.signal,
      cache: 'no-store',
    });

    const text = await response.text();
    let payload: unknown = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }

    const requestId = response.headers.get('x-request-id');
    if (!response.ok) {
      const message = isRecord(payload) && typeof payload.error === 'string' ? payload.error : 'Could not complete the request.';
      const retryAfter = Number(response.headers.get('retry-after'));
      const apiError = new ApiError(message, response.status, requestId, retryAfter > 0 ? retryAfter : null);
      if (response.status === 401) void supabase.auth.signOut();
      log('warn', 'dashboard.api.failed', {
        path,
        method,
        status: response.status,
        request_id: requestId,
        error: errorDetails(apiError),
      });
      throw apiError;
    }

    return payload as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      if (timeout.timedOut()) throw new ApiError('The request timed out. Try again.', 408, null, null);
      throw error;
    }
    throw error;
  } finally {
    timeout.cleanup();
  }
}

export function getKeys(signal?: AbortSignal): Promise<KeyList> {
  return request<KeyList>('/keys', 'GET', undefined, signal);
}

export function getUsage(signal?: AbortSignal): Promise<Usage> {
  return request<Usage>('/usage', 'GET', undefined, signal);
}

export function createKey(name: string): Promise<CreatedKey> {
  return request<CreatedKey>('/keys', 'POST', { name });
}

export function revokeKey(id: string): Promise<{ revoked: true }> {
  return request<{ revoked: true }>(`/keys/${id}`, 'DELETE');
}
