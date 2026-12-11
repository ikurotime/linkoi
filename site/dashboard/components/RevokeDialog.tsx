import { useEffect, useRef } from 'react';
import type { ApiKey } from '../api';

export function RevokeDialog({
  item,
  pending,
  onCancel,
  onConfirm,
}: {
  item: ApiKey | null;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (item) dialog.current?.showModal();
    else dialog.current?.close();
  }, [item]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="revoke-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id="revoke-title">Revoke this key?</h2>
      <p>{item?.name} will stop working immediately. Update any apps using it before revoking.</p>
      <div className="dialog-actions">
        <button type="button" className="danger" onClick={onConfirm} disabled={pending}>
          {pending ? 'Revoking…' : 'Revoke key'}
        </button>
        <button type="button" onClick={onCancel}>
          Keep key
        </button>
      </div>
    </dialog>
  );
}
