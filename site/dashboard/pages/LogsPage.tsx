import { useState } from 'react';
import type { RequestEvent, StatusClass } from '../api';
import { StatusMessage } from '../components/StatusMessage';
import { formatDateTime } from '../format';
import { toApiError, useEventsQuery, useKeysQuery } from '../queries';

const statusOptions: { value: '' | StatusClass; label: string }[] = [
  { value: '', label: 'All statuses' },
  { value: 'success', label: 'Success (2xx)' },
  { value: 'client', label: 'Client errors (4xx)' },
  { value: 'server', label: 'Server errors (5xx)' },
  { value: 'rate_limited', label: 'Rate limited (429)' },
];

function statusLabel(status: number): string {
  if (status === 429) return 'Rate limited';
  if (status >= 500) return 'Server error';
  if (status >= 400) return 'Client error';
  if (status >= 200) return 'Success';
  return String(status);
}

function statusTone(status: number): string {
  if (status === 429) return 'status-warn';
  if (status >= 500) return 'status-error';
  if (status >= 400) return 'status-warn';
  return 'status-ok';
}

function EventRow({ event, keyName }: { event: RequestEvent; keyName: string }) {
  return (
    <tr>
      <td className="nowrap">{formatDateTime(event.created_at)}</td>
      <td>
        <strong>{keyName}</strong>
      </td>
      <td>
        <span className={`status-badge ${statusTone(event.status)}`}>
          {event.status} · {statusLabel(event.status)}
        </span>
      </td>
      <td>{event.cache ?? '—'}</td>
      <td className="nowrap">{event.latency_ms}ms</td>
      <td>
        <code title={event.request_id}>{event.request_id.slice(0, 12)}…</code>
      </td>
    </tr>
  );
}

export function LogsPage() {
  const [statusClass, setStatusClass] = useState<'' | StatusClass>('');
  const [keyId, setKeyId] = useState('');
  const keysQuery = useKeysQuery();
  const eventsQuery = useEventsQuery({
    statusClass: statusClass || undefined,
    keyId: keyId || undefined,
  });
  const keys = keysQuery.data?.keys ?? [];
  const events = eventsQuery.data?.pages.flatMap((page) => page.events) ?? [];
  const error = toApiError(eventsQuery.error ?? keysQuery.error);
  const loading = eventsQuery.isLoading;
  const message = error?.message ?? (loading ? 'Loading requests…' : '');
  const keyNames = new Map(keys.map((key) => [key.id, key.name]));
  const refreshing = eventsQuery.isFetching && !eventsQuery.isFetchingNextPage;

  return (
    <>
      <StatusMessage message={message} reference={error?.requestId ?? null} error={Boolean(error)} />
      <section className="page-heading">
        <div>
          <h2>Request logs</h2>
          <p>Recent request outcomes. Target URLs are never stored in this log.</p>
        </div>
        <button type="button" onClick={() => void eventsQuery.refetch()} disabled={refreshing}>
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </section>

      <section className="panel">
        <div className="filters">
          <label>
            Status
            <select value={statusClass} onChange={(event) => setStatusClass(event.target.value as '' | StatusClass)}>
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Key
            <select value={keyId} onChange={(event) => setKeyId(event.target.value)}>
              <option value="">All keys</option>
              {keys.map((key) => (
                <option key={key.id} value={key.id}>
                  {key.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {!loading && events.length === 0 ? (
          <p className="empty">No requests match these filters yet.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table logs-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Key</th>
                  <th>Status</th>
                  <th>Cache</th>
                  <th>Latency</th>
                  <th>Request</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <EventRow key={event.request_id} event={event} keyName={keyNames.get(event.key_id) ?? 'Deleted key'} />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {eventsQuery.hasNextPage ? (
          <button
            type="button"
            className="load-more"
            onClick={() => void eventsQuery.fetchNextPage()}
            disabled={eventsQuery.isFetchingNextPage}
          >
            {eventsQuery.isFetchingNextPage ? 'Loading…' : 'Load more'}
          </button>
        ) : null}
      </section>
    </>
  );
}
