const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export function formatDate(value: string | null | undefined): string {
  return value ? dateFormat.format(new Date(value)) : 'Never';
}

export function formatNumber(value: number | undefined): string {
  return (value ?? 0).toLocaleString();
}

const dateTimeFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

export function formatDateTime(value: string | null | undefined): string {
  return value ? dateTimeFormat.format(new Date(value)) : '—';
}
