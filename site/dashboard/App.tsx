import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { ApiError, createKey, getKeys, getUsage, revokeKey, type ApiKey, type CreatedKey } from './api';
import { signInWithGitHub, signOut, useSession } from './auth';
import { config } from './config';

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

function formatDate(value: string | null): string {
  return value ? dateFormat.format(new Date(value)) : 'Never';
}

function formatNumber(value: number | undefined): string {
  return (value ?? 0).toLocaleString();
}

function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && [401, 403, 429].includes(error.status)) return false;
  return failureCount < 1;
}

function StatusMessage({ message, reference, error }: { message: string; reference: string | null; error: boolean }) {
  return (
    <output id="status" aria-live="polite" className={error ? 'error' : undefined}>
      {message}
      {reference ? <span className="reference"> Reference: {reference}</span> : null}
    </output>
  );
}

function Login({ onSignIn, busy }: { onSignIn: () => void; busy: boolean }) {
  return (
    <section id="login">
      <div className="eyebrow">A little more behind every link</div>
      <h1>
        Your next idea
        <br />
        starts with a link.
      </h1>
      <p>Create an API key. Turn the URLs in your app into useful metadata.</p>
      <button id="github" className="primary" onClick={onSignIn} disabled={busy}>
        {busy ? 'Opening GitHub…' : 'Continue with GitHub'} <span aria-hidden="true">↗</span>
      </button>
      <p className="small">
        Developer preview · 1,000 requests per month.
        <br />
        No payment details required.
      </p>
    </section>
  );
}

function KeyRow({ item, onRevoke }: { item: ApiKey; onRevoke: (item: ApiKey) => void }) {
  return (
    <article className="key-row">
      <div>
        <h3>{item.name}</h3>
        <code>{item.prefix}…</code>
      </div>
      <div className="key-meta">
        <p>
          {formatNumber(item.requests_total)} requests · Last used {formatDate(item.last_used_at)}
        </p>
        <p>Created {formatDate(item.created_at)}</p>
      </div>
      {item.revoked_at ? (
        <span className="muted">Revoked</span>
      ) : (
        <div className="key-actions">
          <button type="button" onClick={() => onRevoke(item)} aria-label={`Revoke ${item.name}`}>
            Revoke
          </button>
        </div>
      )}
    </article>
  );
}

function NewKeyDialog({
  item,
  onClose,
}: {
  item: CreatedKey | null;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');

  useEffect(() => {
    if (!item) {
      dialog.current?.close();
      return;
    }
    dialog.current?.showModal();
  }, [item]);

  async function copy(): Promise<void> {
    if (!item) return;
    try {
      await navigator.clipboard.writeText(item.key);
      setCopyStatus('Copied. Store it as a server environment variable.');
    } catch {
      input.current?.select();
      setCopyStatus('Select and copy the key manually.');
    }
  }

  function close(): void {
    if (!saved) return;
    dialog.current?.close();
    onClose();
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="key-title"
      onCancel={(event) => event.preventDefault()}
    >
      <h2 id="key-title">Your key is ready</h2>
      <p>Copy it now. We store only its hash and cannot show it again.</p>
      <label htmlFor="new-key">API key</label>
      <input ref={input} id="new-key" readOnly spellCheck={false} value={item?.key ?? ''} />
      <div className="dialog-actions">
        <button type="button" className="primary" onClick={() => void copy()}>
          Copy key
        </button>
        <button type="button" onClick={close} disabled={!saved}>
          I’ve saved it
        </button>
      </div>
      <label className="save-check">
        <input type="checkbox" checked={saved} onChange={(event) => setSaved(event.target.checked)} />
        I have stored this key in a safe place
      </label>
      <output>{copyStatus}</output>
    </dialog>
  );
}

function RevokeDialog({
  item,
  pending,
  onCancel,
  onConfirm,
}: {
  item: ApiKey | null;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (item) dialog.current?.showModal();
    else dialog.current?.close();
  }, [item]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="revoke-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id="revoke-title">Revoke this key?</h2>
      <p>
        {item?.name} will stop working immediately. Update any apps using it before revoking.
      </p>
      <div className="dialog-actions">
        <button type="button" className="danger" onClick={onConfirm} disabled={pending}>
          {pending ? 'Revoking…' : 'Revoke key'}
        </button>
        <button type="button" onClick={onCancel}>
          Keep key
        </button>
      </div>
    </dialog>
  );
}

function Console({ session, externalError }: { session: Session; externalError: string | null }) {
  const [newKey, setNewKey] = useState<CreatedKey | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiKey | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState('');

  const keysQuery = useQuery({
    queryKey: ['keys'],
    queryFn: ({ signal }) => getKeys(signal),
    retry: shouldRetry,
  });
  const usageQuery = useQuery({
    queryKey: ['usage'],
    queryFn: ({ signal }) => getUsage(signal),
    retry: shouldRetry,
  });

  const createMutation = useMutation({
    mutationFn: (name: string) => createKey(name),
    onSuccess: (created) => {
      setActionError(null);
      setNotice('');
      setNewKey(created);
      void Promise.all([keysQuery.refetch(), usageQuery.refetch()]);
    },
    onError: (error) => setActionError(error instanceof ApiError ? error : new ApiError(error.message, 500, null, null)),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => revokeKey(id),
    onSuccess: () => {
      setActionError(null);
      setNotice('Key revoked.');
      setRevokeTarget(null);
      void Promise.all([keysQuery.refetch(), usageQuery.refetch()]);
    },
    onError: (error) => setActionError(error instanceof ApiError ? error : new ApiError(error.message, 500, null, null)),
  });

  const keys = keysQuery.data?.keys ?? [];
  const usage = usageQuery.data;
  const activeKeys = keys.filter((item) => !item.revoked_at).length;
  const loading = keysQuery.isLoading || usageQuery.isLoading;
  const fetching = keysQuery.isFetching || usageQuery.isFetching;
  const queryError = keysQuery.error ?? usageQuery.error;
  const error =
    actionError ??
    (queryError instanceof ApiError
      ? queryError
      : queryError
        ? new ApiError(queryError.message, 500, null, null)
        : null);
  const message = externalError ?? error?.message ?? (loading ? 'Loading your keys…' : notice);
  const reference = error?.requestId ?? null;
  const hasError = Boolean(externalError ?? error);
  const user = session.user;
  const metadata = user.user_metadata;
  const displayName =
    typeof metadata.user_name === 'string'
      ? metadata.user_name
      : typeof metadata.full_name === 'string'
        ? metadata.full_name
        : user.email ?? 'Signed in with GitHub';
  const avatarUrl = typeof metadata.avatar_url === 'string' ? metadata.avatar_url : null;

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
      <StatusMessage message={message} reference={reference} error={hasError} />
      <section id="console">
        <div className="heading">
          <div>
            <div className="eyebrow">Developer console</div>
            <h1>Your API keys</h1>
            <p id="identity">
              {avatarUrl ? <img className="avatar" src={avatarUrl} alt="" width="28" height="28" /> : null}
              <span>{displayName}</span>
            </p>
          </div>
          <span className="preview">Developer preview</span>
        </div>

        <section className="usage" aria-labelledby="usage-title">
          <div>
            <h2 id="usage-title">This month</h2>
            <p>
              <strong>{formatNumber(usage?.month_requests)}</strong>
              <span> / {formatNumber(usage?.monthly_limit)} requests</span>
            </p>
            <progress
              aria-label="Monthly API usage"
              max={usage?.monthly_limit ?? 1000}
              value={usage?.month_requests ?? 0}
            />
          </div>
          <div>
            <h2>Request limit</h2>
            <p>{usage ? `${usage.minute_limit} requests / minute` : '—'}</p>
            <span className="muted">Shared across your keys</span>
          </div>
          <div>
            <h2>API endpoint</h2>
            <code>{config.apiBaseUrl}</code>
            <p className="muted">Resets on the first of each month, UTC.</p>
          </div>
        </section>

        <div className="section-heading">
          <div>
            <h2>Keys</h2>
            <p>
              {activeKeys} of 10 active. Use a separate key for each app. Keep keys on your server.
            </p>
          </div>
          <button type="button" onClick={refresh} disabled={fetching}>
            {fetching ? 'Refreshing…' : 'Refresh'}
          </button>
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

        <section className="quickstart">
          <div>
            <div className="eyebrow">Your first request</div>
            <h2>Make yourself at home.</h2>
            <p>
              Install the client in your server application. Read the response from <code>data</code>.
            </p>
            <a href="/docs/http-api/">Read the API reference ↗</a>
          </div>
          <pre>
            <code>{`import { createClient } from '@linkoi/client'

const linkoi = createClient({
  apiKey: process.env.LINKOI_API_KEY,
})

const { data } = await linkoi.resolve(
  'https://example.com'
)`}</code>
          </pre>
        </section>

        <p className="small">
          Each accepted metadata request counts toward your limit, including cached results and upstream
          failures. Invalid keys and health checks do not count.
        </p>
      </section>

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

export function App() {
  const { session, loading, error } = useSession();
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  async function signIn(): Promise<void> {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGitHub();
    } catch (cause) {
      setAuthError(cause instanceof Error ? cause.message : 'Could not sign in.');
      setSigningIn(false);
    }
  }

  async function signOutNow(): Promise<void> {
    setAuthError(null);
    try {
      await signOut();
    } catch (cause) {
      setAuthError(cause instanceof Error ? cause.message : 'Could not sign out.');
    }
  }

  const message = authError ?? error ?? (loading ? 'Connecting…' : '');

  return (
    <>
      <header>
        <a className="brand" href="/">
          <img src="/koi.svg" alt="" width="32" height="32" />
          linkoi <span>console</span>
        </a>
        <nav aria-label="Main">
          <a href="/docs/">Docs ↗</a>
          {session ? (
            <button id="signout" type="button" onClick={() => void signOutNow()}>
              Sign out
            </button>
          ) : null}
        </nav>
      </header>

      <main id="main">
        {session ? null : <StatusMessage message={message} reference={null} error={Boolean(authError ?? error)} />}
        {loading ? null : session ? (
          <Console session={session} externalError={authError} />
        ) : (
          <Login onSignIn={() => void signIn()} busy={signingIn} />
        )}
      </main>

      <footer>
        <img src="/koi.svg" width="22" height="22" alt="" /> Linkoi · Built for the links you keep.
      </footer>
    </>
  );
}
