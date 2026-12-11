import { Link } from 'react-router-dom';
import { Quickstart } from '../components/Quickstart';
import { StatusMessage } from '../components/StatusMessage';
import { UsageSummary } from '../components/UsageSummary';
import { formatDate, formatNumber } from '../format';
import { toApiError, useKeysQuery, useUsageQuery } from '../queries';

export function OverviewPage() {
  const keysQuery = useKeysQuery();
  const usageQuery = useUsageQuery();
  const keys = keysQuery.data?.keys ?? [];
  const usage = usageQuery.data;
  const activeKeys = keys.filter((item) => !item.revoked_at);
  const totalRequests = keys.reduce((total, item) => total + item.requests_total, 0);
  const error = toApiError(keysQuery.error ?? usageQuery.error);
  const loading = keysQuery.isLoading || usageQuery.isLoading;
  const message = error?.message ?? (loading ? 'Loading your dashboard…' : '');
  const recentKeys = keys.slice(0, 3);

  return (
    <>
      <StatusMessage message={message} reference={error?.requestId ?? null} error={Boolean(error)} />
      <section className="page-heading">
        <div>
          <h2>Everything at a glance</h2>
          <p>Track usage, manage access, and get a request running.</p>
        </div>
        <Link className="button primary" to="/keys">
          Create a key <span aria-hidden="true">↗</span>
        </Link>
      </section>

      <UsageSummary usage={usage} />

      <div className="overview-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Active keys</h2>
              <p>
                {activeKeys.length} of 10 active. Shared across your account.
              </p>
            </div>
            <Link to="/keys">Manage ↗</Link>
          </div>
          {recentKeys.length === 0 && !loading ? (
            <p className="empty">No keys yet. Create your first key to start using the API.</p>
          ) : (
            <div className="overview-keys">
              {recentKeys.map((item) => (
                <div className="overview-key" key={item.id}>
                  <div>
                    <strong>{item.name}</strong>
                    <code>{item.prefix}…</code>
                  </div>
                  <div>
                    <span>{formatNumber(item.requests_total)} requests</span>
                    <span>{item.revoked_at ? 'Revoked' : `Created ${formatDate(item.created_at)}`}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-heading">
            <h2>Usage snapshot</h2>
            <Link to="/usage">Details ↗</Link>
          </div>
          <dl className="stat-list">
            <div>
              <dt>Total requests</dt>
              <dd>{formatNumber(totalRequests)}</dd>
            </div>
            <div>
              <dt>This month</dt>
              <dd>{formatNumber(usage?.month_requests)}</dd>
            </div>
            <div>
              <dt>Active keys</dt>
              <dd>
                {activeKeys.length}
                <span> / 10</span>
              </dd>
            </div>
            <div>
              <dt>Rate limit</dt>
              <dd>{usage ? `${usage.minute_limit}/min` : '—'}</dd>
            </div>
          </dl>
        </section>
      </div>

      <Quickstart />
    </>
  );
}
