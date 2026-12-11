import { useState } from 'react';
import { Link } from 'react-router-dom';
import { StatusMessage } from '../components/StatusMessage';
import { UsageChart } from '../components/UsageChart';
import { formatNumber } from '../format';
import { toApiError, useUsageSeriesQuery } from '../queries';
import { aggregateByKey, averageLatency, buildDailySeries, percent, sumPoints } from '../usage';

const ranges = [7, 30, 90] as const;

export function UsagePage() {
  const [days, setDays] = useState<(typeof ranges)[number]>(30);
  const seriesQuery = useUsageSeriesQuery(days);
  const series = seriesQuery.data;
  const points = series ? buildDailySeries(series, days) : [];
  const keyUsage = series ? aggregateByKey(series) : [];
  const total = sumPoints(points);
  const cacheTotal = total.cacheHits + total.cacheMisses;
  const error = toApiError(seriesQuery.error);
  const loading = seriesQuery.isLoading;
  const message = error?.message ?? (loading ? 'Loading usage…' : '');

  return (
    <>
      <StatusMessage message={message} reference={error?.requestId ?? null} error={Boolean(error)} />
      <section className="page-heading">
        <div>
          <h2>Usage</h2>
          <p>Requests, cache behavior, and latency across your keys.</p>
        </div>
        <fieldset className="range-picker">
          <legend className="sr-only">Usage range</legend>
          {ranges.map((range) => (
            <button
              key={range}
              type="button"
              className={days === range ? 'active' : undefined}
              aria-pressed={days === range}
              onClick={() => setDays(range)}
            >
              {range}d
            </button>
          ))}
        </fieldset>
      </section>

      <div className="metric-grid">
        <div>
          <span>Requests</span>
          <strong>{formatNumber(total.requests)}</strong>
        </div>
        <div>
          <span>Success rate</span>
          <strong>{percent(total.success, total.requests)}%</strong>
        </div>
        <div>
          <span>Cache hit rate</span>
          <strong>{percent(total.cacheHits, cacheTotal)}%</strong>
        </div>
        <div>
          <span>Avg latency</span>
          <strong>{averageLatency(total.latencySum, total.latencySamples)}ms</strong>
        </div>
      </div>

      <section className="panel chart-panel">
        <div className="panel-heading">
          <div>
            <h2>Requests per day</h2>
            <p>Admitted API requests over the selected window.</p>
          </div>
        </div>
        {loading ? <p className="empty">Loading chart…</p> : <UsageChart points={points} />}
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>By key</h2>
            <p>Usage attributed to each API key.</p>
          </div>
          <Link to="/logs">View logs ↗</Link>
        </div>
        {!loading && keyUsage.length === 0 ? (
          <p className="empty">No requests recorded in this window.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Requests</th>
                  <th>Success</th>
                  <th>Cache</th>
                  <th>Avg latency</th>
                </tr>
              </thead>
              <tbody>
                {keyUsage.map((key) => (
                  <tr key={key.keyId}>
                    <td>
                      <strong>{key.name}</strong>
                      <code>{key.prefix}…</code>
                    </td>
                    <td>{formatNumber(key.requests)}</td>
                    <td>{percent(key.success, key.requests)}%</td>
                    <td>{percent(key.cacheHits, key.cacheHits + key.cacheMisses)}%</td>
                    <td>{averageLatency(key.latencySum, key.latencySamples)}ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
