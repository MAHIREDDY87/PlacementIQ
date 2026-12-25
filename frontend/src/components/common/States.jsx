import { CircleAlert, Inbox } from 'lucide-react';
import { Button } from './Button.jsx';

export const Skeleton = ({ className = '' }) => <div aria-hidden className={`animate-pulse rounded-lg bg-line/70 ${className}`} />;

export function EmptyState({ title, children, action, icon: Icon = Inbox }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <Icon className="mb-3 size-7 text-ink-3" strokeWidth={1.5} aria-hidden />
      <p className="font-semibold">{title}</p>
      {children && <p className="mt-1 max-w-md text-ink-2">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-12 text-center">
      <CircleAlert className="mb-3 size-7 text-bad" strokeWidth={1.5} aria-hidden />
      <p className="font-semibold">This could not be loaded</p>
      <p className="mt-1 max-w-md text-ink-2">{message}</p>
      {onRetry && <Button variant="secondary" className="mt-4" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

/** Shows the right state for a useApi result, and `children(data)` once there is data. */
export function Loadable({ query, skeleton = <Skeleton className="h-64" />, children }) {
  if (query.error) return <div className="panel"><ErrorState message={query.error} onRetry={query.reload} /></div>;
  if (!query.data) return <div role="status" aria-label="Loading">{skeleton}</div>;
  return <div className={`transition-opacity ${query.loading ? 'opacity-60' : ''}`}>{children(query.data)}</div>;
}
