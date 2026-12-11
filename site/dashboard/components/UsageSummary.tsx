import type { Usage } from '../api';
import { config } from '../config';
import { formatNumber } from '../format';

export function UsageSummary({ usage }: { usage: Usage | undefined }) {
  return (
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
  );
}
