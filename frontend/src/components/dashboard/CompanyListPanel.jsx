import { Link } from 'react-router-dom';
import { CompanyLogo } from '../common/CompanyLogo.jsx';
import { Panel } from '../common/Page.jsx';

/** items: [{ id, name, logo, detail, value }] */
export function CompanyListPanel({ title, items, emptyText, more }) {
  return (
    <Panel title={title} actions={more && <Link to={more.to} className="text-sm font-semibold text-brand hover:underline">{more.label}</Link>}>
      {items.length ? (
        <ul className="-mx-2">
          {items.map((item) => (
            <li key={item.id}>
              <Link to={item.to ?? `/companies/${item.id}`} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-canvas">
                <CompanyLogo name={item.name} logo={item.logo} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{item.name}</span>
                  <span className="block truncate text-sm text-ink-3">{item.detail}</span>
                </span>
                <span className="text-sm font-medium">{item.value}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="py-6 text-center text-ink-3">{emptyText}</p>}
    </Panel>
  );
}
