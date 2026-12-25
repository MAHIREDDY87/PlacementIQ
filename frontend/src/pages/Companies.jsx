import { Building2, FileUp, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { DataTable, Pagination } from '../components/common/DataTable.jsx';
import { FilterSelect, SearchInput } from '../components/common/Field.jsx';
import { ExportButton, FilterBar, PageHeader } from '../components/common/Page.jsx';
import { EmptyState } from '../components/common/States.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { CompanyCell } from '../components/companies/CompanyCell.jsx';
import { CompanyForm } from '../components/companies/CompanyForm.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { useFilters } from '../hooks/useFilters.js';
import { date } from '../utils/format.js';

const columns = [
  { key: 'name', header: 'Company', sort: 'name', cell: (c) => <CompanyCell id={c._id} name={c.name} logo={c.logo} detail={c.website && c.website.replace(/^https?:\/\/(www\.)?|\/$/g, '')} /> },
  { key: 'type', header: 'Type', cell: (c) => c.companyType },
  { key: 'visit', header: 'Visit date', sort: 'visitDate', descFirst: true, className: 'whitespace-nowrap', cell: (c) => date(c.visitDate) },
  { key: 'season', header: 'Season', className: 'whitespace-nowrap', cell: (c) => c.placementYear },
  { key: 'drive', header: 'Drive', className: 'whitespace-nowrap', cell: (c) => c.driveType },
  { key: 'location', header: 'Location', cell: (c) => c.location || <span className="text-ink-3">Not set</span> },
  { key: 'roles', header: 'Roles', align: 'right', cell: (c) => <span title={c.roles.map((r) => r.name).join(', ')}>{c.rolesOffered}</span> },
  { key: 'status', header: 'Status', cell: (c) => <StatusBadge status={c.recruitmentStatus} /> },
];

export default function Companies() {
  const { isAdmin } = useAuth();
  const { placementYear, meta, loading, seasonLabel } = useSeason();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [filters, setFilters] = useFilters({ search: '', type: '', status: '', sort: '-visitDate', page: 1 });
  const filterParams = { placementYear, search: filters.search, companyType: filters.type, recruitmentStatus: filters.status, sort: filters.sort };
  const { data, error, loading: fetching, reload } = useApi(loading ? null : '/companies', { ...filterParams, page: filters.page, limit: 15 });
  const filtered = filters.search || filters.type || filters.status;

  return (
    <>
      <PageHeader title="Companies" description={`Companies recruiting on campus in ${seasonLabel}.`}>
        <ExportButton type="companies" params={filterParams} />
        {isAdmin && <Button variant="secondary" icon={FileUp} onClick={() => navigate('/admin/import')}>Import</Button>}
        {isAdmin && <Button icon={Plus} onClick={() => setAdding(true)}>Add company</Button>}
      </PageHeader>
      <FilterBar>
        <SearchInput placeholder="Search name or location" value={filters.search} onChange={(search) => setFilters({ search })} />
        <FilterSelect label="Company type" all="All types" options={meta?.companyTypes ?? []} value={filters.type} onChange={(type) => setFilters({ type })} />
        <FilterSelect label="Recruitment status" all="All statuses" options={meta?.recruitmentStatuses ?? []} value={filters.status} onChange={(status) => setFilters({ status })} />
        {filtered && <Button variant="ghost" onClick={() => setFilters({ search: '', type: '', status: '' })}>Clear filters</Button>}
      </FilterBar>
      <DataTable
        caption="Companies" columns={columns} rows={data?.items} loading={fetching} error={error} onRetry={reload}
        sort={filters.sort} onSort={(sort) => setFilters({ sort })}
        empty={<EmptyState icon={Building2} title={filtered ? 'No companies match these filters' : `No companies in ${seasonLabel} yet`}>{filtered ? 'Try a different search or clear the filters.' : isAdmin ? 'Add the first company to start tracking this season.' : 'Companies appear here once the placement cell adds them.'}</EmptyState>}
        footer={<Pagination pagination={data?.pagination} noun="company" onPage={(page) => setFilters({ page })} />}
      />
      {adding && <CompanyForm onClose={() => setAdding(false)} onSaved={(company) => navigate(`/companies/${company._id}`)} />}
    </>
  );
}
