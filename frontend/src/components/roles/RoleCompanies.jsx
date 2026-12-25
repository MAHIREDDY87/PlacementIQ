import { Link } from 'react-router-dom';
import { useApi } from '../../hooks/useApi.js';
import { branches, lpa, plural } from '../../utils/format.js';
import { Modal } from '../common/Modal.jsx';
import { EmptyState, ErrorState, Skeleton } from '../common/States.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { CompanyCell } from '../companies/CompanyCell.jsx';

/** Every company offering a role (or category) under the filters of the page that opened it. */
export function RoleCompanies({ roleId, params, seasonLabel, byCategory, onClose }) {
  const { data, error, reload } = useApi(`/analytics/roles/${roleId}/companies`, { ...params, includeCategory: byCategory });
  const title = data ? (byCategory ? data.role.category : data.role.roleName) : 'Companies offering this role';
  return (
    <Modal title={title} size="lg" onClose={onClose} description={data && `${plural(data.uniqueCompanies, 'unique company', 'unique companies')} and ${plural(data.totalAssociations, 'opening')} in ${seasonLabel}`}>
      {error && <ErrorState message={error} onRetry={reload} />}
      {!error && !data && <Skeleton className="h-56" />}
      {data && !data.companies.length && <EmptyState title="No companies offered this role">Try another season or remove the department filter.</EmptyState>}
      {data && (
        <ul className="divide-y divide-line">
          {data.companies.map((c) => (
            <li key={c.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[15rem_1fr]">
              <div className="space-y-2">
                <CompanyCell id={c.id} name={c.name} logo={c.logo} detail={`${c.companyType}, ${c.placementYear}`} />
                <StatusBadge status={c.recruitmentStatus} />
              </div>
              <ul className="space-y-2.5">
                {c.jobs.map((j) => (
                  <li key={j.id} className="flex justify-between gap-4">
                    <span>
                      <Link to={`/openings/${j.id}`} className="block font-medium hover:text-brand hover:underline">{j.originalJobTitle}</Link>
                      <span className="block text-sm text-ink-3">{byCategory && `${j.roleName}. `}{branches(j.eligibleBranches)}{j.minimumCGPA !== null && `, CGPA ${j.minimumCGPA} and above`}</span>
                    </span>
                    <span className="font-semibold whitespace-nowrap">{lpa(j.package, '')}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
