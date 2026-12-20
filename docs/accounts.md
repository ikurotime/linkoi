# Hosted accounts

The hosted API uses Supabase Auth for GitHub sign-in. The dashboard sends the session access token to `linkoi-accounts`; the function checks it with `auth.getUser` before listing, creating, or revoking keys. Ownership filters apply to every key operation.

Keys contain 32 random bytes with an `lk_live_` prefix. The creation response shows the raw key once. Postgres stores a SHA-256 hash, a display prefix, name, owner, timestamps, and usage. Both tables have RLS enabled with no public policies or public grants. Only the server service role can read or modify them.

The Cloudflare gateway sends user keys to the account function for authorization. An atomic Postgres transaction checks revocation, account status, and shared minute/month counters before forwarding the request. The extractor receives only its internal credential. Authorization outages fail closed.

## Deploy

1. Apply the SQL files in `supabase/migrations` in order to your Supabase project.
2. Enable GitHub Auth. Configure the OAuth callback as `https://PROJECT.supabase.co/auth/v1/callback`, Site URL as your site origin, and allow its `/dashboard/` redirect.
3. Deploy `supabase/functions/linkoi-accounts/index.ts`, including its relative dependencies in `packages/accounts/src`. Disable platform JWT verification for this function because it performs custom session/API-key verification itself. The Supabase runtime supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; never put the service-role key in the website.
4. Set `SITE_ORIGINS` in the Edge Function environment to a comma-separated list of allowed dashboard origins. Include `https://linkoi.dev` and both local development origins if needed: `http://127.0.0.1:4323` and `http://localhost:4323`. Set `INTERNAL_EVENT_TOKEN` to a server-only shared secret used by the gateway to record request events.
5. Copy `site/.env.example` to `site/.env` and set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_ACCOUNTS_URL`, and `VITE_API_BASE_URL` for the website build.
6. Configure `ACCOUNTS_URL` and `SUPABASE_PUBLISHABLE_KEY` in `deploy/api.jsonc`. Set the Cloudflare `EXTRACTION_API_KEY` secret to match the backing extractor's `API_KEY`, and set `ACCOUNTS_EVENT_SECRET` to the same value as `INTERNAL_EVENT_TOKEN`. Set `ENVIRONMENT` and `VERSION` for log records. Deploy the gateway and website.

The default account allowance is 1,000 metadata requests per UTC month and 60 per UTC minute, with at most 10 active keys. Counters are shared by all keys belonging to the account. Admitted requests consume quota even if extraction later fails. Health checks do not consume quota, but the hosted gateway still requires an API key for `/health`. Hosted cache deletion is disabled.

Admitted requests increment `linkoi_usage_daily`. Completed requests are recorded in `linkoi_request_events` by the gateway through the internal `/events` endpoint, which also updates daily outcome, cache, and latency counters. The events table intentionally does not store target URLs.

The accounts function writes structured JSON logs with request identifiers, route, status, duration, environment, version, and safe account or key identifiers. Set the Edge Function `ENVIRONMENT` and `VERSION` variables for those fields. Authorization headers, keys, hashes, and request bodies are never logged. See [observability](./observability.md).

Do not remove the service-role column grant on `auth.users`: the invoker function needs the ID and disabled/deleted status columns to reject disabled accounts. It has no grant to read password or identity fields.
