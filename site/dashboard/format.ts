const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export function formatDate(value: string | null | undefined): string {
  return value ? dateFormat.format(new Date(value)) : 'Never';
}

export function formatNumber(value: number | undefined): string {
  return (value ?? 0).toLocaleString();
}
