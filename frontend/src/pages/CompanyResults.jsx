import { ChevronDown, Trophy } from 'lucide-react';
import { useState } from 'react';
import { DataTable, Pagination } from '../components/common/DataTable.jsx';
import { SearchInput } from '../components/common/Field.jsx';
import { ExportButton, FilterBar, PageHeader } from '../components/common/Page.jsx';
import { EmptyState } from '../components/common/States.jsx';
import { IconButton } from '../components/common/Button.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { CompanyCell } from '../components/companies/CompanyCell.jsx';
import { ResultTabs } from '../components/placement/ResultTabs.jsx';
import { RoleResultsTable } from '../components/placement/RoleResultsTable.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { useFilters } from '../hooks/useFilters.js';
import { date, lpa, number } from '../utils/format.js';

export default function CompanyResults() {
  const { placementYear, seasonLabel, loading } = useSeason();
  const [filters, setFilters] = useFilters({ search: '', sort: '-resultsPublishedAt', page: 1 });
  const [openId, setOpenId] = useState(null);
  const { data, error, loading: fetching, reload } = useApi(loading ? null : '/placement-results', { placementYear, ...filters, status: 'Published', limit: 15 });
  const columns = [
    { key: 'company', header: 'Company', cell: (r) => <CompanyCell id={r.companyId?._id} name={r.companyId?.name} logo={r.companyId?.logo} detail={r.placementYear} /> },
    { key: 'status', header: 'Results', cell: (r) => <StatusBadge status={r.status} /> },
    { key: 'registered', header: 'Registered', align: 'right', cell: (r) => number(r.totalRegistered, '–') },
    { key: 'participated', header: 'Participated', align: 'right', cell: (r) => number(r.totalParticipated, '–') },
    { key: 'selected', header: 'Selected', align: 'right', sort: 'totalSelected', descFirst: true, cell: (r) => <strong>{number(r.totalSelected)}</strong> },
    { key: 'highest', header: 'Highest', align: 'right', className: 'whitespace-nowrap', cell: (r) => lpa(r.highestPackage, '–') },
    { key: 'average', header: 'Average', align: 'right', className: 'whitespace-nowrap', cell: (r) => lpa(r.averagePackage, '–') },
    { key: 'completed', header: 'Completed', className: 'whitespace-nowrap', cell: (r) => date(r.recruitmentCompletedAt) },
    { key: 'published', header: 'Published', sort: 'resultsPublishedAt', descFirst: true, className: 'whitespace-nowrap', cell: (r) => date(r.resultsPublishedAt) },
    {
      key: 'more', header: <span className="sr-only">Selections by role</span>,
      cell: (r) => <IconButton label={`${openId === r._id ? 'Hide' : 'Show'} ${r.companyId?.name} selections by role`} aria-expanded={openId === r._id} icon={ChevronDown} className={openId === r._id ? 'rotate-180' : ''} onClick={() => setOpenId((v) => (v === r._id ? null : r._id))} />,
    },
  ];
  return (
    <>
      <PageHeader title="Placement Results" description={`Verified results published by the placement cell for ${seasonLabel}.`}>
        <ExportButton type="company-results" params={{ placementYear }} />
      </PageHeader>
      <ResultTabs />
      <FilterBar><SearchInput placeholder="Search companies" value={filters.search} onChange={(search) => setFilters({ search })} /></FilterBar>
      <DataTable
        caption="Company results" columns={columns} rows={data?.items} loading={fetching} error={error} onRetry={reload}
        sort={filters.sort} onSort={(sort) => setFilters({ sort })}
        renderExpanded={(r) => openId === r._id && <div className="rounded-lg bg-canvas px-4 py-2"><RoleResultsTable rows={r.roleResults.map((x) => ({ ...x, roleId: x.roleId?._id, roleName: x.roleId?.roleName }))} /></div>}
        empty={<EmptyState icon={Trophy} title="No published results">Results appear here after the placement cell verifies and publishes them.</EmptyState>}
        footer={<Pagination pagination={data?.pagination} noun="result" onPage={(page) => setFilters({ page })} />}
      />
    </>
  );
}
