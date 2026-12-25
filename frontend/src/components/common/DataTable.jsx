import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import { plural } from '../../utils/format.js';
import { IconButton } from './Button.jsx';
import { ErrorState, Skeleton } from './States.jsx';

/**
 * columns: [{ key, header, cell: (row) => node, align, sort: 'field' }]
 * sort is a string such as "name" or "-name", as the API expects.
 */
export function DataTable({ caption, columns, rows, rowKey = (r) => r._id, sort, onSort, empty, loading, error, onRetry, renderExpanded, footer }) {
  const showSkeleton = loading && !rows;
  return (
    <div className="panel overflow-hidden">
      {error ? <ErrorState message={error} onRetry={onRetry} /> : (
        <div className="relative overflow-x-auto" aria-busy={loading || undefined}>
          <table className={`w-full border-collapse text-left transition-opacity ${loading && rows ? 'opacity-60' : ''}`}>
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr className="border-b border-line text-sm text-ink-2">
                {columns.map((c) => <HeaderCell key={c.key} column={c} sort={sort} onSort={onSort} />)}
              </tr>
            </thead>
            <tbody>
              {showSkeleton && Array.from({ length: 6 }, (_, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  {columns.map((c) => <td key={c.key} className="px-4 py-3.5"><Skeleton className="h-4 w-3/4 min-w-12" /></td>)}
                </tr>
              ))}
              {rows?.map((row) => {
                const expanded = renderExpanded?.(row);
                return (
                  <RowGroup key={rowKey(row)}>
                    <tr className={`border-line hover:bg-canvas/70 ${expanded ? '' : 'border-b last:border-0'}`}>
                      {columns.map((c) => (
                        <td key={c.key} className={`px-3 py-3 align-middle first:pl-4 last:pr-4 ${c.align === 'right' ? 'text-right tabular-nums' : ''} ${c.className ?? ''}`}>{c.cell(row)}</td>
                      ))}
                    </tr>
                    {expanded && <tr className="border-b border-line"><td colSpan={columns.length} className="px-4 pb-4">{expanded}</td></tr>}
                  </RowGroup>
                );
              })}
            </tbody>
          </table>
          {rows && !rows.length && empty}
        </div>
      )}
      {footer}
    </div>
  );
}

const RowGroup = ({ children }) => children;

function HeaderCell({ column, sort, onSort }) {
  const right = column.align === 'right';
  const base = `px-3 py-3 font-semibold first:pl-4 last:pr-4 whitespace-nowrap ${right ? 'text-right' : ''}`;
  if (!column.sort || !onSort) return <th scope="col" className={base}>{column.header}</th>;
  const active = sort?.replace('-', '') === column.sort;
  const descending = sort?.startsWith('-');
  const Icon = !active ? ChevronsUpDown : descending ? ArrowDown : ArrowUp;
  // Numbers and dates are most useful largest first; names start from A.
  const next = active ? (descending ? column.sort : `-${column.sort}`) : (column.descFirst ? `-${column.sort}` : column.sort);
  return (
    <th scope="col" className={base} aria-sort={active ? (descending ? 'descending' : 'ascending') : 'none'}>
      <button type="button" onClick={() => onSort(next)} className={`inline-flex items-center gap-1 rounded hover:text-ink ${active ? 'text-ink' : ''}`}>
        {column.header}
        <Icon className="size-3.5" aria-hidden />
      </button>
    </th>
  );
}

export function Pagination({ pagination, onPage, noun = 'record' }) {
  if (!pagination || !pagination.total) return null;
  const { page, pages, total, limit } = pagination;
  const from = (page - 1) * limit + 1;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-4 border-t border-line px-4 py-2.5 text-sm text-ink-2">
      <span>{pages > 1 ? `${Math.min(from, total)} to ${Math.min(page * limit, total)} of ${plural(total, noun, noun.replace(/y$/, 'ie') + 's')}` : plural(total, noun, noun.replace(/y$/, 'ie') + 's')}</span>
      {pages > 1 && (
        <span className="flex items-center gap-1">
          <IconButton label="Previous page" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)} />
          <span className="tabular-nums">Page {page} of {pages}</span>
          <IconButton label="Next page" icon={ChevronRight} disabled={page >= pages} onClick={() => onPage(page + 1)} />
        </span>
      )}
    </nav>
  );
}
