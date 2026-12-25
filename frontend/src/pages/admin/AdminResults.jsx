import { Trophy } from 'lucide-react';
import { Button } from '../../components/common/Button.jsx';
import { DataTable, Pagination } from '../../components/common/DataTable.jsx';
import { FilterSelect, SearchInput } from '../../components/common/Field.jsx';
import { FilterBar } from '../../components/common/Page.jsx';
import { EmptyState } from '../../components/common/States.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { CompanyCell } from '../../components/companies/CompanyCell.jsx';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useFilters } from '../../hooks/useFilters.js';
import { date, number } from '../../utils/format.js';

export default function AdminResults() {
  const { placementYear, seasonLabel, loading } = useSeason();
  const [filters, setFilters] = useFilters({ search: '', status: '', sort: '-updatedAt', page: 1 });
  const pending = useApi(loading ? null : '/recruitment', { placementYear, recruitmentStatus: 'Results Pending', sort: 'visitDate', limit: 100 });
  const results = useApi(loading ? null : '/placement-results', { placementYear, ...filters, limit: 15 });
  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 text-lg font-bold">Waiting for results</h2>
        <DataTable
          caption="Companies with results pending" rows={pending.data?.items} loading={pending.loading} error={pending.error} onRetry={pending.reload}
          columns={[
            { key: 'company', header: 'Company', cell: (c) => <CompanyCell id={c._id} name={c.name} logo={c.logo} detail={c.placementYear} /> },
            { key: 'visit', header: 'Visit date', cell: (c) => date(c.visitDate) },
            { key: 'registered', header: 'Registered', align: 'right', cell: (c) => number(c.registered, '–') },
            { key: 'action', header: <span className="sr-only">Actions</span>, className: 'text-right', cell: (c) => <Button size="sm" to={`/admin/results/${c._id}`}>Enter results</Button> },
          ]}
          empty={<EmptyState title="Nothing is waiting">When a drive finishes, set its status to Results Pending in the Recruitment Tracker and it appears here.</EmptyState>}
        />
      </section>
      <section>
        <h2 className="mb-3 text-lg font-bold">All results in {seasonLabel}</h2>
        <FilterBar>
          <SearchInput placeholder="Search companies" value={filters.search} onChange={(search) => setFilters({ search })} />
          <FilterSelect label="Result status" all="All results" options={['Draft', 'Verified', 'Published']} value={filters.status} onChange={(status) => setFilters({ status })} />
        </FilterBar>
        <DataTable
          caption="Placement results" rows={results.data?.items} loading={results.loading} error={results.error} onRetry={results.reload} sort={filters.sort} onSort={(sort) => setFilters({ sort })}
          columns={[
            { key: 'company', header: 'Company', cell: (r) => <CompanyCell id={r.companyId?._id} name={r.companyId?.name} logo={r.companyId?.logo} detail={r.placementYear} /> },
            { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            { key: 'selected', header: 'Selected', align: 'right', sort: 'totalSelected', descFirst: true, cell: (r) => number(r.totalSelected, '–') },
            { key: 'verified', header: 'Verified by', cell: (r) => r.verifiedBy?.name ?? <span className="text-ink-3">Not verified</span> },
            { key: 'published', header: 'Published', sort: 'resultsPublishedAt', descFirst: true, cell: (r) => date(r.resultsPublishedAt, 'Not published') },
            { key: 'action', header: <span className="sr-only">Actions</span>, className: 'text-right', cell: (r) => <Button size="sm" variant="secondary" aria-label={`Open ${r.companyId?.name} results`} to={`/admin/results/${r.companyId?._id}`}>Open</Button> },
          ]}
          empty={<EmptyState icon={Trophy} title="No results here">No results match these filters.</EmptyState>}
          footer={<Pagination pagination={results.data?.pagination} noun="result" onPage={(page) => setFilters({ page })} />}
        />
      </section>
    </div>
  );
}
