export function StatusMessage({
  message,
  reference,
  error,
}: {
  message: string;
  reference: string | null;
  error: boolean;
}) {
  return (
    <output id="status" aria-live="polite" className={error ? 'error' : undefined}>
      {message}
      {reference ? <span className="reference"> Reference: {reference}</span> : null}
    </output>
  );
}
