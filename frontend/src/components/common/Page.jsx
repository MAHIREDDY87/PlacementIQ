import { Download, Info } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { toast } from 'sonner';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { downloadCsv, errorMessage } from '../../services/api.js';
import { Button } from './Button.jsx';

export function PageHeader({ title, description, children }) {
  usePageTitle(title);
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-ink-2">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function ExportButton({ type, params, label = 'Export CSV' }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await downloadCsv(type, params);
      toast.success('CSV downloaded');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return <Button variant="secondary" icon={Download} loading={busy} onClick={run}>{label}</Button>;
}

export function TabLinks({ label, tabs }) {
  return (
    <nav aria-label={label} className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map(({ to, label: text, end }) => (
        <NavLink
          key={to} to={to} end={end}
          className={({ isActive }) => `-mb-px border-b-2 px-3 py-2.5 font-semibold whitespace-nowrap ${isActive ? 'border-brand text-brand' : 'border-transparent text-ink-2 hover:text-ink'}`}
        >
          {text}
        </NavLink>
      ))}
    </nav>
  );
}

export const FilterBar = ({ children }) => <div className="mb-4 flex flex-wrap items-center gap-2">{children}</div>;

export function Panel({ title, description, actions, className = '', children }) {
  return (
    <section className={`panel min-w-0 p-5 ${className}`}>
      {title && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-bold">{title}</h2>
            {description && <p className="text-sm text-ink-2">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** Explains a figure when asked. It opens in place, so it works by touch and keyboard and is never cut off. */
function Figure({ label, value, hint, unavailable, help, to }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col px-5 py-4 shadow-[1px_1px_0_0_var(--color-line)]">
      <dt className="flex items-start justify-between gap-1 text-sm text-ink-2">
        {label}
        {help && (
          <button type="button" title={help} aria-label={`About ${label}`} aria-expanded={open} onClick={() => setOpen((v) => !v)} className="-m-1.5 shrink-0 rounded-md p-1.5 text-ink-3 hover:text-ink">
            <Info className="size-3.5" aria-hidden />
          </button>
        )}
      </dt>
      <dd className={`mt-1 font-bold tracking-tight ${unavailable ? 'text-lg text-ink-3' : 'text-[1.625rem] leading-tight'}`}>
        {to && !unavailable ? <Link to={to} aria-label={`${label}: ${value}. See the records`} className="underline decoration-line-strong decoration-2 underline-offset-4 hover:text-brand hover:decoration-brand">{value}</Link> : value}
      </dd>
      {hint && <dd className="mt-1 text-sm text-ink-3">{hint}</dd>}
      {open && <dd className="mt-2 rounded-lg bg-canvas px-3 py-2 text-sm text-ink-2">{help}</dd>}
    </div>
  );
}

/** A group of figures sharing one panel. items: [{ label, value, hint, unavailable, help, to }] */
export function StatGroup({ title, items, columns = 'sm:grid-cols-2 lg:grid-cols-5' }) {
  return (
    <section className="panel flex flex-col overflow-hidden">
      {title && <h2 className="px-5 pt-4 text-sm font-semibold text-ink-2">{title}</h2>}
      <dl className={`grid flex-1 grid-cols-2 gap-px ${columns}`}>
        {items.map((item) => <Figure key={item.label} {...item} />)}
      </dl>
    </section>
  );
}

export function DefinitionList({ items }) {
  return (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-ink-3">{label}</dt>
          <dd className="font-medium break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
