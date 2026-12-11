import type { ApiKey } from '../api';
import { formatDate, formatNumber } from '../format';

export function KeyRow({ item, onRevoke }: { item: ApiKey; onRevoke: (item: ApiKey) => void }) {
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
