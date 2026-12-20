# Observability and logging

Linkoi emits structured JSON logs from the dashboard, the accounts Edge Function, the Cloudflare gateway, and the extraction Worker. Logs are operational data, separate from the account audit trail and from user-facing usage charts.

## Request correlation

The gateway accepts `x-request-id` or `x-client-request-id`, validates it, or generates a UUID. It forwards the same identifier to the accounts function and the extractor, sets it on the response, and the dashboard displays it with API errors. Use this identifier when investigating a request.

## Log schema

Every line is one JSON object:

```json
{
  "ts": "2026-12-10T20:33:32.123Z",
  "level": "info",
  "service": "linkoi-gateway",
  "env": "production",
  "version": "0.1.1",
  "event": "extract.completed",
  "request_id": "req_...",
  "method": "GET",
  "route": "/",
  "status": 200,
  "duration_ms": 42,
  "key_id": "uuid",
  "cache": "hit",
  "quota_remaining": 999,
  "error_code": null
}
```

Services use stable event names such as `accounts.keys.created`, `accounts.authorize`, `extract.completed`, `extract.failed`, `cache.revalidate.failed`, and `dashboard.api.failed`. Keep field names stable so logs remain queryable.

## Redaction

Never log authorization headers, API keys, hashes, cookies, session tokens, request bodies, HTML, or target URLs. The shared logger redacts known credential fields and replaces absolute URLs in text with `[redacted-url]`. Operational errors log a name, message, and stack after redaction. Account identifiers may be logged as internal UUIDs; use a pseudonymous identifier if the retention policy requires it.

## Levels and sampling

Use `error` for failed operations that need investigation, `warn` for rejected authentication, quota, or URL requests, `info` for successful account changes and extraction completions, and `debug` for development diagnostics. Production loggers should not emit debug events. High-volume successful extraction logs can be sampled by the log drain when traffic grows.

## Storage and retention

Cloudflare Workers Logs, Logpush, and Analytics Engine cover the gateway and extractor. Supabase stores request telemetry in `linkoi_usage_daily` and `linkoi_request_events`; the latter stores request identifiers, status, cache state, latency, and error codes but never target URLs. Supabase logs cover the Edge Function and Postgres. The dashboard reports Web Vitals and browser errors through the structured client logger. Add an external error tracker when the retention and privacy policy allow it. Start with 7 to 30 days of operational retention and a longer retention period for audit records. Restrict access to logs and document the retention period before storing user identifiers. Request events currently have no automatic pruning job; add one before retention becomes a compliance requirement.

## Alerts

Alert on sustained 5xx rates, accounts service 503s, authorization 401 spikes, quota 429 spikes, extraction p95 latency, and revalidation failures. Do not alert on individual client errors. Route alerts to the on-call owner and include a runbook link with the request identifier fields needed for investigation.

## Environment

The gateway reads `ENVIRONMENT` and `VERSION` for log records. The dashboard reports Vite mode. Set both gateway variables during deployment so logs identify the release. The accounts function uses the Supabase runtime and the `SITE_ORIGINS` setting for CORS.
