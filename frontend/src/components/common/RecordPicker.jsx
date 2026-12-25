import { useState } from 'react';
import { useApi } from '../../hooks/useApi.js';
import { useDebounced } from '../../hooks/useDebounced.js';
import { Field } from './Field.jsx';

/** Searches an API list as you type and picks one record. Works with the arrow keys and Enter. */
export function RecordPicker({ label, error, url, params, placeholder, describe, value, onChange }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const search = useDebounced(text, 200);
  const { data, loading } = useApi(open ? url : null, { ...params, search, limit: 8 });
  const items = data?.items ?? [];

  const pick = (item) => {
    onChange(item);
    setOpen(false);
    setText('');
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      if (items.length) setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length);
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (items[active]) pick(items[active]);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <Field label={label} error={error}>
      {(field) => (
        <div className="relative">
          <input
            {...field} className="control" role="combobox" aria-expanded={open} aria-controls={`${field.id}-list`} autoComplete="off"
            aria-activedescendant={open && items[active] ? `${field.id}-${active}` : undefined}
            placeholder={placeholder}
            value={open ? text : value ? describe(value).title : ''}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); }}
            onKeyDown={onKeyDown}
          />
          {open && (
            <ul id={`${field.id}-list`} role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-line bg-surface p-1 shadow-pop">
              {items.map((item, i) => {
                const { title, detail } = describe(item);
                return (
                  <li
                    key={item._id} id={`${field.id}-${i}`} role="option" aria-selected={i === active}
                    className={`cursor-pointer rounded-md px-3 py-2 ${i === active ? 'bg-brand-soft' : ''}`}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => { e.preventDefault(); pick(item); }}
                  >
                    <span className="block font-medium">{title}</span>
                    <span className="block text-sm text-ink-3">{detail}</span>
                  </li>
                );
              })}
              {!items.length && <li className="px-3 py-2 text-sm text-ink-3">{loading ? 'Searching…' : 'No matches'}</li>}
            </ul>
          )}
        </div>
      )}
    </Field>
  );
}
