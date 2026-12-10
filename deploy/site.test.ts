import { expect, it } from 'bun:test';
import site from './site.js';

it('adds security headers to asset responses', async () => {
  const response = await site.fetch(new Request('https://linkoi.dev/dashboard/'), {
    ASSETS: {
      fetch: async () => new Response('ok', { headers: { 'content-type': 'text/html' } }),
    },
  });
  expect(response.status).toBe(200);
  expect(response.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  expect(response.headers.get('strict-transport-security')).toContain('max-age=31536000');
  expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  expect(response.headers.get('x-frame-options')).toBe('DENY');
});
