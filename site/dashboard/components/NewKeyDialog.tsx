import { useEffect, useRef, useState } from 'react';
import type { CreatedKey } from '../api';

export function NewKeyDialog({ item, onClose }: { item: CreatedKey | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');

  useEffect(() => {
    if (!item) {
      dialog.current?.close();
      return;
    }
    dialog.current?.showModal();
  }, [item]);

  async function copy(): Promise<void> {
    if (!item) return;
    try {
      await navigator.clipboard.writeText(item.key);
      setCopyStatus('Copied. Store it as a server environment variable.');
    } catch {
      input.current?.select();
      setCopyStatus('Select and copy the key manually.');
    }
  }

  function close(): void {
    if (!saved) return;
    dialog.current?.close();
    onClose();
  }

  return (
    <dialog ref={dialog} aria-labelledby="key-title" onCancel={(event) => event.preventDefault()}>
      <h2 id="key-title">Your key is ready</h2>
      <p>Copy it now. We store only its hash and cannot show it again.</p>
      <label htmlFor="new-key">API key</label>
      <input ref={input} id="new-key" readOnly spellCheck={false} value={item?.key ?? ''} />
      <div className="dialog-actions">
        <button type="button" className="primary" onClick={() => void copy()}>
          Copy key
        </button>
        <button type="button" onClick={close} disabled={!saved}>
          I’ve saved it
        </button>
      </div>
      <label className="save-check">
        <input type="checkbox" checked={saved} onChange={(event) => setSaved(event.target.checked)} />
        I have stored this key in a safe place
      </label>
      <output>{copyStatus}</output>
    </dialog>
  );
}
