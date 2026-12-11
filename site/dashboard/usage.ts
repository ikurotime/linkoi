import type { UsageDay, UsageSeries } from './api';

export interface DailyPoint {
  day: string;
  requests: number;
  success: number;
  clientErrors: number;
  serverErrors: number;
  rateLimited: number;
  cacheHits: number;
  cacheMisses: number;
  latencySum: number;
  latencySamples: number;
}

export interface KeyUsage extends DailyPoint {
  keyId: string;
  name: string;
  prefix: string;
}

function emptyDay(day: string): DailyPoint {
  return {
    day,
    requests: 0,
    success: 0,
    clientErrors: 0,
    serverErrors: 0,
    rateLimited: 0,
    cacheHits: 0,
    cacheMisses: 0,
    latencySum: 0,
    latencySamples: 0,
  };
}

function addRow(point: DailyPoint, row: UsageDay): void {
  point.requests += row.requests;
  point.success += row.success;
  point.clientErrors += row.client_errors;
  point.serverErrors += row.server_errors;
  point.rateLimited += row.rate_limited;
  point.cacheHits += row.cache_hits;
  point.cacheMisses += row.cache_misses;
  point.latencySum += row.latency_ms_sum;
  point.latencySamples += row.latency_samples;
}

export function aggregateByDay(rows: UsageDay[]): Map<string, DailyPoint> {
  const result = new Map<string, DailyPoint>();
  for (const row of rows) {
    const point = result.get(row.day) ?? emptyDay(row.day);
    addRow(point, row);
    result.set(row.day, point);
  }
  return result;
}

export function buildDailySeries(series: UsageSeries, days: number): DailyPoint[] {
  const aggregated = aggregateByDay(series.days);
  const today = new Date();
  const result: DailyPoint[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset));
    const day = date.toISOString().slice(0, 10);
    result.push(aggregated.get(day) ?? emptyDay(day));
  }
  return result;
}

export function aggregateByKey(series: UsageSeries): KeyUsage[] {
  const keys = new Map(series.keys.map((key) => [key.id, key]));
  const totals = new Map<string, KeyUsage>();
  for (const row of series.days) {
    const key = keys.get(row.key_id);
    const existing = totals.get(row.key_id);
    const point: KeyUsage =
      existing ??
      {
        ...emptyDay(row.day),
        keyId: row.key_id,
        name: key?.name ?? 'Deleted key',
        prefix: key?.prefix ?? 'unknown',
      };
    addRow(point, row);
    totals.set(row.key_id, point);
  }
  return [...totals.values()].sort((a, b) => b.requests - a.requests);
}

export function percent(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 1000) / 10 : 0;
}

export function averageLatency(sum: number, samples: number): number {
  return samples > 0 ? Math.round(sum / samples) : 0;
}

export function sumPoints(points: DailyPoint[]): DailyPoint {
  const total = emptyDay('');
  for (const point of points) {
    total.requests += point.requests;
    total.success += point.success;
    total.clientErrors += point.clientErrors;
    total.serverErrors += point.serverErrors;
    total.rateLimited += point.rateLimited;
    total.cacheHits += point.cacheHits;
    total.cacheMisses += point.cacheMisses;
    total.latencySum += point.latencySum;
    total.latencySamples += point.latencySamples;
  }
  return total;
}
