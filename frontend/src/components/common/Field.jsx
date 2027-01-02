import { Eye, EyeOff, Search } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useDebounced } from '../../hooks/useDebounced.js';

/** "Full name" becomes "Enter full name", for boxes that have no text of their own. Short forms such as CGPA keep their capitals. */
const textFor = (label) => (typeof label === 'string' ? `Enter ${/^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label}` : undefined);

/** Label, control, hint and error wired together. `children` receives the props for the control. */
export function Field({ label, error, hint, optional, className = '', children }) {
  const id = useId();
  const note = error?.message ?? error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
        {optional && <span className="ml-1 font-normal text-ink-3">(optional)</span>}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? 'text-bad' : 'text-ink-3'}`}>{note}</p>}
    </div>
  );
}

export function Input({ label, error, hint, optional, wrapperClass, className = '', ...props }) {
  return (
    <Field label={label} error={error} hint={hint} optional={optional} className={wrapperClass}>
      {(field) => <input className={`control ${className}`} placeholder={textFor(label)} {...field} {...props} />}
    </Field>
  );
}

export const NumberInput = (props) => <Input type="number" step="any" min="0" inputMode="decimal" {...props} />;

export function Textarea({ label, error, hint, optional, wrapperClass, rows = 3, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} optional={optional} className={wrapperClass}>
      {(field) => <textarea rows={rows} className="control h-auto py-2" placeholder={textFor(label)} {...field} {...props} />}
    </Field>
  );
}

const toOption = (o) => (typeof o === 'string' ? { value: o, label: o } : o);

export function Select({ label, error, hint, optional, wrapperClass, options = [], placeholder, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} optional={optional} className={wrapperClass}>
      {(field) => (
        <select className="control pr-8" {...field} {...props}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map(toOption).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </Field>
  );
}

/** Compact select for filter rows; its label is for assistive technology only. */
export function FilterSelect({ label, value, onChange, options, all }) {
  return (
    <select aria-label={label} className="control w-auto max-w-full pr-8 sm:max-w-60" value={value} onChange={(e) => onChange(e.target.value)}>
      {all && <option value="">{all}</option>}
      {options.map(toOption).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function SearchInput({ value, onChange, placeholder }) {
  const [text, setText] = useState(value);
  const debounced = useDebounced(text);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (debounced !== value) onChange(debounced);
    // Only typing triggers this; a value changed from outside is handled by the effect above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);
  return (
    <div className="relative min-w-52 flex-1 sm:max-w-xs">
      <Search className="pointer-events-none absolute top-3 left-3 size-4 text-ink-3" aria-hidden />
      <input type="search" aria-label={placeholder} placeholder={placeholder} className="control pl-9" value={text} onChange={(e) => setText(e.target.value)} />
    </div>
  );
}

export function PasswordInput({ label, error, hint, ...props }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <Field label={label} error={error} hint={hint}>
      {(field) => (
        <div className="relative">
          <input type={visible ? 'text' : 'password'} className="control pr-11" placeholder={textFor(label)} {...field} {...props} />
          <button
            type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? 'Hide password' : 'Show password'}
            className="absolute top-0.5 right-0.5 grid size-9 place-items-center rounded-lg text-ink-3 hover:text-ink"
          >
            <Icon className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </Field>
  );
}

export function CheckboxGroup({ label, hint, options, value, onChange }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <div className="grid max-h-56 gap-x-5 gap-y-2 overflow-y-auto rounded-lg border border-line p-3 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox" className="size-4 accent-brand" checked={value.includes(o.value)}
              onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))}
            />
            {o.label}
          </label>
        ))}
      </div>
      {hint && <p className="mt-1.5 text-sm text-ink-3">{hint}</p>}
    </fieldset>
  );
}

export function FormError({ children }) {
  if (!children) return null;
  return <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm font-medium text-bad">{children}</p>;
}
