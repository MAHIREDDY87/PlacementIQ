import { ListChecks } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../components/common/Button.jsx';
import { DataTable, Pagination } from '../components/common/DataTable.jsx';
import { FilterSelect, SearchInput } from '../components/common/Field.jsx';
import { FilterBar, PageHeader } from '../components/common/Page.jsx';
import { EmptyState } from '../components/common/States.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { CompanyCell, RoleNames } from '../components/companies/CompanyCell.jsx';
import { StatusForm } from '../components/companies/StatusForm.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { useFilters } from '../hooks/useFilters.js';
import { date, number } from '../utils/format.js';

const count = (v) => number(v, '–');

export default function Recruitment() {
  const { isAdmin } = useAuth();
  const { placementYear, seasonLabel, meta, loading } = useSeason();
  const [filters, setFilters] = useFilters({ search: '', status: '', sort: '-visitDate', page: 1 });
  const [editing, setEditing] = useState(null);
  const { data, error, loading: fetching, reload } = useApi(loading ? null : '/recruitment', {
    placementYear, search: filters.search, recruitmentStatus: filters.status, sort: filters.sort, page: filters.page, limit: 20,
  });
  const columns = [
    { key: 'company', header: 'Company', sort: 'name', cell: (c) => <CompanyCell id={c._id} name={c.name} logo={c.logo} detail={placementYear ? undefined : c.placementYear} /> },
    { key: 'status', header: 'Status', cell: (c) => <StatusBadge status={c.recruitmentStatus} /> },
    { key: 'roles', header: 'Roles offered', className: 'min-w-56', cell: (c) => <RoleNames roles={c.roles} /> },
    { key: 'visit', header: 'Visit date', sort: 'visitDate', descFirst: true, className: 'whitespace-nowrap', cell: (c) => date(c.visitDate) },
    { key: 'registered', header: 'Registered', align: 'right', cell: (c) => count(c.registered) },
    { key: 'participated', header: 'Participated', align: 'right', cell: (c) => count(c.participated) },
    { key: 'selected', header: 'Selected', align: 'right', cell: (c) => count(c.selected) },
    { key: 'updated', header: 'Last updated', sort: 'updatedAt', descFirst: true, className: 'whitespace-nowrap', cell: (c) => date(c.updatedAt) },
    ...(isAdmin ? [{
      key: 'actions', header: <span className="sr-only">Actions</span>, className: 'whitespace-nowrap text-right',
      cell: (c) => (
        <span className="inline-flex gap-2">
          {c.recruitmentStatus === 'Results Pending' && <Button size="sm" to={`/admin/results/${c._id}`}>Enter results</Button>}
          <Button size="sm" variant="secondary" aria-label={`Update ${c.name}`} onClick={() => setEditing(c)}>Update</Button>
        </span>
      ),
    }] : []),
  ];
  return (
    <>
      <PageHeader title="Recruitment Tracker" description={`The stage of every drive in ${seasonLabel}. A drive is completed only when its verified results are published.`} />
      <FilterBar>
        <SearchInput placeholder="Search companies" value={filters.search} onChange={(search) => setFilters({ search })} />
        <FilterSelect label="Recruitment status" all="All statuses" options={meta?.recruitmentStatuses ?? []} value={filters.status} onChange={(status) => setFilters({ status })} />
      </FilterBar>
      <DataTable
        caption="Recruitment drives" columns={columns} rows={data?.items} loading={fetching} error={error} onRetry={reload}
        sort={filters.sort} onSort={(sort) => setFilters({ sort })}
        empty={<EmptyState icon={ListChecks} title="No drives here">No company in {seasonLabel} matches these filters.</EmptyState>}
        footer={<Pagination pagination={data?.pagination} noun="drive" onPage={(page) => setFilters({ page })} />}
      />
      {editing && <StatusForm company={editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </>
  );
}
