import { EllipsisVertical } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IconButton } from './Button.jsx';

/** A three-dot button that opens a short list of actions: [{ label, icon, onSelect, danger, disabled }]. */
export function Menu({ label, items }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const options = () => [...box.current.querySelectorAll('[role=menuitem]:not(:disabled)')];
  const close = (refocus) => {
    setOpen(false);
    if (refocus) box.current.querySelector('button').focus();
  };
  useEffect(() => {
    if (!open) return undefined;
    options()[0]?.focus();
    const outside = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  const onKeyDown = (e) => {
    if (!open) return;
    if (e.key === 'Escape') close(true);
    if (e.key === 'Tab') close();
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const list = options();
    list[(list.indexOf(document.activeElement) + step + list.length) % list.length]?.focus();
  };
  return (
    <span ref={box} className="relative inline-flex" onKeyDown={onKeyDown}>
      <IconButton label={label} icon={EllipsisVertical} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} />
      {open && (
        <span role="menu" aria-label={label} className="absolute top-full right-0 z-20 mt-1 flex w-48 flex-col rounded-lg border border-line-strong bg-surface p-1 shadow-lg">
          {items.map(({ label: text, icon: Icon, onSelect, danger, disabled }) => (
            <button
              key={text} type="button" role="menuitem" disabled={disabled} onClick={() => { close(true); onSelect(); }}
              className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-left font-medium hover:bg-canvas focus-visible:bg-canvas disabled:opacity-55 ${danger ? 'text-bad' : ''}`}
            >
              <Icon className="size-4 shrink-0" aria-hidden />{text}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
