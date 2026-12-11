import { useState, type FormEvent } from 'react';
import type { ApiKey, ApiError as ApiErrorType, CreatedKey } from '../api';
import { createKey, revokeKey } from '../api';
import { KeyRow } from '../components/KeyRow';
import { NewKeyDialog } from '../components/NewKeyDialog';
import { RevokeDialog } from '../components/RevokeDialog';
import { StatusMessage } from '../components/StatusMessage';
import { formatNumber } from '../format';
import { toApiError, useKeysQuery, useUsageQuery } from '../queries';
import { useMutation } from '@tanstack/react-query';

export function KeysPage() {
  const [newKey, setNewKey] = useState<CreatedKey | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiKey | null>(null);
  const [actionError, setActionError] = useState<ApiErrorType | null>(null);
  const [notice, setNotice] = useState('');
  const keysQuery = useKeysQuery();
  const usageQuery = useUsageQuery();

  const createMutation = useMutation({
    mutationFn: (name: string) => createKey(name),
    onSuccess: (created) => {
      setActionError(null);
      setNotice('');
      setNewKey(created);
      void Promise.all([keysQuery.refetch(), usageQuery.refetch()]);
    },
    onError: (error) => setActionError(toApiError(error)),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => revokeKey(id),
    onSuccess: () => {
      setActionError(null);
      setNotice('Key revoked.');
      setRevokeTarget(null);
      void Promise.all([keysQuery.refetch(), usageQuery.refetch()]);
    },
    onError: (error) => setActionError(toApiError(error)),
  });

  const keys = keysQuery.data?.keys ?? [];
  const usage = usageQuery.data;
  const activeKeys = keys.filter((item) => !item.revoked_at);
  const totalRequests = keys.reduce((total, item) => total + item.requests_total, 0);
  const loading = keysQuery.isLoading || usageQuery.isLoading;
  const fetching = keysQuery.isFetching || usageQuery.isFetching;
  const queryError = toApiError(keysQuery.error ?? usageQuery.error);
  const error = actionError ?? queryError;
  const message = error?.message ?? (loading ? 'Loading your keys…' : notice);

  function submitCreate(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.namedItem('name');
    if (!(input instanceof HTMLInputElement)) return;
    const name = input.value.trim();
    if (!name) return;
    setActionError(null);
    createMutation.mutate(name, {
      onSuccess: () => {
        input.value = '';
      },
    });
  }

  function refresh(): void {
    setActionError(null);
    setNotice('');
    void Promise.all([keysQuery.refetch(), usageQuery.refetch()]);
  }

  return (
    <>
      <StatusMessage message={message} reference={error?.requestId ?? null} error={Boolean(error)} />
      <section className="page-heading">
        <div>
          <h2>API keys</h2>
          <p>Use a separate key for each app. Keep keys on your server.</p>
        </div>
        <span className="counter">
          {activeKeys.length} of 10 active
        </span>
      </section>

      <div className="mini-stats">
        <div>
          <span>Active keys</span>
          <strong>{activeKeys.length}</strong>
        </div>
        <div>
          <span>Total requests</span>
          <strong>{formatNumber(totalRequests)}</strong>
        </div>
        <div>
          <span>This month</span>
          <strong>{formatNumber(usage?.month_requests)}</strong>
        </div>
      </div>

      <form id="create" onSubmit={submitCreate}>
        <label htmlFor="key-name">Key name</label>
        <div className="create-row">
          <input
            id="key-name"
            name="name"
            required
            maxLength={64}
            placeholder="e.g. Production app"
            autoComplete="off"
          />
          <button className="primary" type="submit" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Creating…' : 'Create key'}
          </button>
        </div>
      </form>

      <div className="section-heading">
        <div>
          <h2>Your keys</h2>
          <p>Revoked keys stay listed for reference but stop working immediately.</p>
        </div>
        <button type="button" onClick={refresh} disabled={fetching}>
          {fetching ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      <div id="key-list" aria-live="polite">
        {loading ? <p className="empty">Loading keys…</p> : null}
        {!loading && keys.length === 0 ? (
          <p className="empty">No keys yet. Name your first app above to get started.</p>
        ) : null}
        {keys.map((item) => (
          <KeyRow
            key={item.id}
            item={item}
            onRevoke={(target) => {
              setActionError(null);
              setRevokeTarget(target);
            }}
          />
        ))}
      </div>

      <NewKeyDialog key={newKey?.id ?? 'empty'} item={newKey} onClose={() => setNewKey(null)} />
      <RevokeDialog
        item={revokeTarget}
        pending={revokeMutation.isPending}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => {
          if (revokeTarget) revokeMutation.mutate(revokeTarget.id);
        }}
      />
    </>
  );
}
