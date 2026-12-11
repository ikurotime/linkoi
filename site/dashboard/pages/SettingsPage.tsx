import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import type { DashboardContext } from '../components/DashboardLayout';
import { StatusMessage } from '../components/StatusMessage';
import { config } from '../config';
import { formatDate, formatNumber } from '../format';
import { toApiError, useUsageQuery } from '../queries';

export function SettingsPage() {
  const { session, signOut } = useOutletContext<DashboardContext>();
  const usageQuery = useUsageQuery();
  const usage = usageQuery.data;
  const usageError = toApiError(usageQuery.error);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const user = session.user;
  const metadata = user.user_metadata ?? {};
  const displayName =
    typeof metadata.user_name === 'string'
      ? metadata.user_name
      : typeof metadata.full_name === 'string'
        ? metadata.full_name
        : user.email ?? 'Signed in with GitHub';
  const avatarUrl = typeof metadata.avatar_url === 'string' ? metadata.avatar_url : null;

  async function handleSignOut(): Promise<void> {
    setSigningOut(true);
    setSignOutError(null);
    try {
      await signOut();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Could not sign out.');
      setSigningOut(false);
    }
  }

  return (
    <>
      <StatusMessage message={usageError?.message ?? ''} reference={usageError?.requestId ?? null} error={Boolean(usageError)} />
      <section className="page-heading">
        <div>
          <h2>Settings</h2>
          <p>Your account, session, and API defaults.</p>
        </div>
      </section>

      <div className="settings-grid">
        <section className="panel">
          <div className="panel-heading">
            <h2>Profile</h2>
          </div>
          <div className="profile-row">
            {avatarUrl ? (
              <img className="avatar avatar-large" src={avatarUrl} alt="" width="48" height="48" />
            ) : (
              <span className="avatar avatar-large avatar-fallback" aria-hidden="true">
                {displayName.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div>
              <strong>{displayName}</strong>
              <span>{user.email ?? 'No public email'}</span>
              <span>Signed in with GitHub</span>
            </div>
          </div>
          <dl className="detail-list">
            <div>
              <dt>Account ID</dt>
              <dd>
                <code>{user.id}</code>
              </dd>
            </div>
            <div>
              <dt>Last sign in</dt>
              <dd>{formatDate(user.last_sign_in_at)}</dd>
            </div>
          </dl>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <h2>API</h2>
          </div>
          <dl className="detail-list">
            <div>
              <dt>Endpoint</dt>
              <dd>
                <code>{config.apiBaseUrl}</code>
              </dd>
            </div>
            <div>
              <dt>Authentication</dt>
              <dd>Bearer API key</dd>
            </div>
            <div>
              <dt>Reference</dt>
              <dd>
                <a href="/docs/http-api/">HTTP API docs ↗</a>
              </dd>
            </div>
          </dl>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <h2>Limits</h2>
          </div>
          <dl className="detail-list">
            <div>
              <dt>Monthly requests</dt>
              <dd>{usage ? formatNumber(usage.monthly_limit) : '—'}</dd>
            </div>
            <div>
              <dt>Requests per minute</dt>
              <dd>{usage ? formatNumber(usage.minute_limit) : '—'}</dd>
            </div>
            <div>
              <dt>Active keys</dt>
              <dd>10</dd>
            </div>
          </dl>
          <p className="muted">Limits are shared across every key on this account.</p>
        </section>

        <section className="panel danger-panel">
          <div className="panel-heading">
            <h2>Session</h2>
          </div>
          <p>Sign out of this browser. API keys created here keep working until you revoke them.</p>
          {signOutError ? (
            <p className="form-error" role="alert">
              {signOutError}
            </p>
          ) : null}
          <button type="button" className="danger" onClick={() => void handleSignOut()} disabled={signingOut}>
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </section>
      </div>
    </>
  );
}
