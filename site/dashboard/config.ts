const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? 'https://fgkhrbvpsgvdoxqamnzi.supabase.co').replace(/\/$/, '');
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_zXjCxp2htQ7zzEYoKx4oBg_4AUxIYeH';
const accountsUrl = (import.meta.env.VITE_ACCOUNTS_URL ?? `${supabaseUrl}/functions/v1/linkoi-accounts`).replace(/\/$/, '');
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'api.linkoi.dev';
const configuredTimeout = Number(import.meta.env.VITE_REQUEST_TIMEOUT_MS ?? 15000);
const requestTimeoutMs = Number.isFinite(configuredTimeout) && configuredTimeout > 0 ? configuredTimeout : 15000;

export const config = Object.freeze({
  supabaseUrl,
  supabasePublishableKey,
  accountsUrl,
  apiBaseUrl,
  requestTimeoutMs,
});
