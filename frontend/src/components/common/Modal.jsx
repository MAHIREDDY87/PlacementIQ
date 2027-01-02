import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { errorMessage } from '../../services/api.js';
import { Button, IconButton } from './Button.jsx';
import { FormError, Textarea } from './Field.jsx';

const WIDTHS = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl' };

/** Mount to open, unmount to close. Uses the native dialog for focus trapping and Escape. */
export function Modal({ title, description, size = 'md', onClose, children }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className={`max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl bg-surface text-ink shadow-pop ${WIDTHS[size]}`}
    >
      <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-surface px-6 py-4">
        <div>
          <h2 id={id} className="text-lg font-bold">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-ink-2">{description}</p>}
        </div>
        <IconButton label="Close" icon={X} onClick={onClose} className="-mr-2" />
      </header>
      <div className="px-6 py-5">{children}</div>
    </dialog>
  );
}

export function FormActions({ onCancel, submitLabel, loading, children }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
      {children}
      <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      <Button type="submit" loading={loading}>{submitLabel}</Button>
    </div>
  );
}

/** onConfirm may throw: the API's reason is then shown and the dialog stays open. */
export function ConfirmDialog({ title, children, confirmLabel, variant = 'danger', reasonLabel, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await onConfirm(reason);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };
  return (
    <Modal title={title} size="sm" onClose={onClose}>
      <div className="space-y-4">
        <div className="text-ink-2">{children}</div>
        {reasonLabel && <Textarea label={reasonLabel} placeholder="Enter the reason" value={reason} onChange={(e) => setReason(e.target.value)} />}
        <FormError>{error}</FormError>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant={variant} loading={busy} disabled={Boolean(reasonLabel) && reason.trim().length < 5} onClick={confirm}>{confirmLabel}</Button>
        </div>
      </div>
    </Modal>
  );
}
