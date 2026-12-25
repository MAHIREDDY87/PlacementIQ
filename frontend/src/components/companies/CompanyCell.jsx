import { Link } from 'react-router-dom';
import { CompanyLogo } from '../common/CompanyLogo.jsx';

export function CompanyCell({ id, name, logo, detail }) {
  return (
    <Link to={`/companies/${id}`} className="group flex min-w-44 items-center gap-3">
      <CompanyLogo name={name} logo={logo} />
      <span className="min-w-0">
        <span className="block font-semibold group-hover:text-brand group-hover:underline">{name}</span>
        {detail && <span className="block text-sm text-ink-3">{detail}</span>}
      </span>
    </Link>
  );
}

/** Up to three role names, then a count. */
export function RoleNames({ roles }) {
  if (!roles.length) return <span className="text-ink-3">None yet</span>;
  const extra = roles.length - 3;
  return <span title={roles.map((r) => r.name).join(', ')}>{roles.slice(0, 3).map((r) => r.name).join(', ')}{extra > 0 && ` and ${extra} more`}</span>;
}
