import { expect, it } from 'bun:test';
import { errorDetails, redact, redactText } from './handler.js';

it('redacts credential fields and urls recursively', () => {
  const output = redact({
    authorization: 'Bearer secret',
    safe: 'visible',
    nested: { apikey: 'public', key: 'lk_live_secret', url: 'https://example.com/private' },
    list: [{ token: 'secret' }],
  });
  expect(output).toEqual({
    authorization: '[redacted]',
    safe: 'visible',
    nested: { apikey: '[redacted]', key: '[redacted]', url: '[redacted]' },
    list: [{ token: '[redacted]' }],
  });
});

it('redacts urls in error messages and text', () => {
  expect(redactText('failed at https://example.com/path?q=1')).toBe('failed at [redacted-url]');
  expect(errorDetails(new Error('failed at https://example.com/path'))).toMatchObject({
    name: 'Error',
    message: 'failed at [redacted-url]',
  });
});
