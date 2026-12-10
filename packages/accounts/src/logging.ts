export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogFields = Record<string, unknown>;
export type LogFn = (level: LogLevel, event: string, fields?: LogFields) => void;

const sensitiveKeys = new Set([
  'authorization',
  'apikey',
  'api_key',
  'cookie',
  'set-cookie',
  'token',
  'access_token',
  'refresh_token',
  'key',
  'key_hash',
  'hash',
  'password',
  'secret',
  'url',
  'href',
  'target',
  'canonical',
]);

const urlPattern = /https?:\/\/[^\s"'<>]+/gi;

export function redactText(value: string): string {
  return value.replace(urlPattern, '[redacted-url]');
}

function redactValue(value: unknown, seen: WeakSet<object>): unknown {
  if (typeof value === 'string') return redactText(value);
  if (Array.isArray(value)) return value.map((item) => redactValue(item, seen));
  if (value && typeof value === 'object') {
    if (seen.has(value)) return '[circular]';
    seen.add(value);
    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      output[key] = sensitiveKeys.has(key.toLowerCase()) ? '[redacted]' : redactValue(item, seen);
    }
    return output;
  }
  return value;
}

export function redact(fields: LogFields): LogFields {
  return redactValue(fields, new WeakSet()) as LogFields;
}

export function errorDetails(error: unknown): LogFields {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: redactText(error.message),
      stack: error.stack ? redactText(error.stack) : null,
    };
  }
  return { name: 'UnknownError', message: redactText(String(error)) };
}

export function logEvent(level: LogLevel, event: string, fields: LogFields = {}): void {
  const record = {
    ...redact(fields),
    ts: new Date().toISOString(),
    level,
    service: 'linkoi-accounts',
    event,
  };
  const line = JSON.stringify(record);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else if (level === 'info') console.info(line);
  else console.debug(line);
}
