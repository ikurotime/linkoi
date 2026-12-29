# Cloudflare deployment

The website deploys with `bun run deploy:site` to the `linkoi-site` Worker at https://linkoi.dev. `deploy/site.js` wraps static assets with security headers, including CSP, HSTS, frame protection, and a strict referrer policy. It runs ahead of static assets (`run_worker_first`) to apply those headers and serve the dashboard shell for client-side routes such as `/dashboard/keys`, `/dashboard/usage`, `/dashboard/logs`, and `/dashboard/settings`. The custom domain is declared in `deploy/site.jsonc`; Cloudflare manages DNS and TLS.

The hosted API deploys with `bun run deploy:api` to the `linkoi` Worker at https://api.linkoi.dev. It forwards through a service binding to the extraction Worker, preserving its KV cache and YouTube secret. Tabstash deploys that extraction service from `packages/linkoi`, which consumes the packed `@linkoi/core` and `@linkoi/worker` packages. Do not delete the backing Worker until its secrets and bindings have been migrated.

Both packages are published at 0.1.1. Tabstash pins the registry versions. Authenticate with npm before publishing future releases.

## Configuration

The website reads `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_ACCOUNTS_URL`, and `VITE_API_BASE_URL` at build time. Defaults are present in `site/dashboard/config.ts` for the hosted deployment; use `site/.env` to override them for forks, staging, or local development.

The gateway reads `ACCOUNTS_URL`, `SUPABASE_PUBLISHABLE_KEY`, `EXTRACTION_API_KEY`, `ACCOUNTS_EVENT_SECRET`, `UPSTREAM_TIMEOUT_MS`, `ENVIRONMENT`, and `VERSION`. `EXTRACTION_API_KEY` and `ACCOUNTS_EVENT_SECRET` are Cloudflare secrets. The accounts Edge Function reads `SITE_ORIGINS`, `INTERNAL_EVENT_TOKEN`, `ENVIRONMENT`, and `VERSION`.

## Verify the endpoint

```sh
curl https://api.linkoi.dev/health -H "Authorization: Bearer $LINKOI_API_KEY"
curl --get https://api.linkoi.dev/ --data-urlencode "url=https://kitmo.app" -H "Authorization: Bearer $LINKOI_API_KEY"
```

All hosted gateway routes require a personal API key. The gateway authorizes it through the accounts function before forwarding to extraction. Health checks do not consume quota but still require a key. Hosted cache deletion is disabled, and SELF_HOSTS rejects recursive extraction targets.

The gateway and accounts function emit structured logs with request identifiers. See [observability](./observability.md) for the schema, redaction rules, retention, and alerts.
