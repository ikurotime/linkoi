import { expect, it } from 'bun:test';
import type { UsageSeries } from './api';
import { aggregateByDay, aggregateByKey, averageLatency, buildDailySeries, percent, sumPoints } from './usage';

const series: UsageSeries = {
  keys: [{ id: 'key-1', name: 'Production', prefix: 'lk_live_1' }],
  days: [
    {
      day: '2026-12-10',
      key_id: 'key-1',
      requests: 4,
      success: 3,
      client_errors: 1,
      server_errors: 0,
      rate_limited: 0,
      cache_hits: 2,
      cache_misses: 2,
      latency_ms_sum: 120,
      latency_samples: 4,
    },
  ],
};

it('aggregates daily rows across keys', () => {
  const day = aggregateByDay(series.days).get('2026-12-10');
  expect(day).toMatchObject({ requests: 4, success: 3, clientErrors: 1, cacheHits: 2 });
  expect(sumPoints([day!]).requests).toBe(4);
  expect(percent(3, 4)).toBe(75);
  expect(averageLatency(120, 4)).toBe(30);
});

it('aggregates per-key totals and fills the requested window', () => {
  const keys = aggregateByKey(series);
  expect(keys).toHaveLength(1);
  expect(keys[0]).toMatchObject({ keyId: 'key-1', name: 'Production', requests: 4 });
  const window = buildDailySeries(series, 3);
  expect(window).toHaveLength(3);
  expect(window[2]?.day).toBe(new Date().toISOString().slice(0, 10));
});
