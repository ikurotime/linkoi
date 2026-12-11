import { expect, it } from 'bun:test';
import site from './site.js';

function assets() {
  const requested: string[] = [];
  return {
    requested,
    ASSETS: {
      fetch: async (request: Request) => {
        requested.push(request.url);
        return new Response('ok', { headers: { 'content-type': 'text/html' } });
      },
    },
  };
}

it('adds security headers to asset responses', async () => {
  const { ASSETS } = assets();
  const response = await site.fetch(new Request('https://linkoi.dev/dashboard/'), { ASSETS });
  expect(response.status).toBe(200);
  expect(response.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  expect(response.headers.get('strict-transport-security')).toContain('max-age=31536000');
  expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  expect(response.headers.get('x-frame-options')).toBe('DENY');
});

it('serves the dashboard shell for client-side routes', async () => {
  const { ASSETS, requested } = assets();
  await site.fetch(new Request('https://linkoi.dev/dashboard/keys?from=nav'), { ASSETS });
  expect(requested).toEqual(['https://linkoi.dev/dashboard/index.html?from=nav']);
});

it('does not rewrite static assets or non-dashboard routes', async () => {
  const { ASSETS, requested } = assets();
  await site.fetch(new Request('https://linkoi.dev/dashboard/index.html'), { ASSETS });
  await site.fetch(new Request('https://linkoi.dev/docs/'), { ASSETS });
  expect(requested).toEqual(['https://linkoi.dev/dashboard/index.html', 'https://linkoi.dev/docs/']);
});
