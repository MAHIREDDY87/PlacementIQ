import { BarChart3 } from 'lucide-react';
import { ChartCard, RankedBars } from '../components/analytics/Charts.jsx';
import { DataTable } from '../components/common/DataTable.jsx';
import { FilterSelect, SearchInput } from '../components/common/Field.jsx';
import { ExportButton, FilterBar, PageHeader } from '../components/common/Page.jsx';
import { EmptyState } from '../components/common/States.jsx';
import { departmentOptions } from '../components/companies/options.js';
import { RoleCompanies } from '../components/roles/RoleCompanies.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { useFilters } from '../hooks/useFilters.js';
import { number } from '../utils/format.js';

export default function RoleAnalytics() {
  const { placementYear, seasonLabel, meta, loading } = useSeason();
  const [filters, setFilters] = useFilters({ search: '', department: '', group: 'role', sort: '-uniqueCompanies', role: '' });
  const byCategory = filters.group === 'category';
  const params = { placementYear, department: filters.department, groupBy: filters.group, search: filters.search, sort: filters.sort };
  const { data, error, loading: fetching, reload } = useApi(loading ? null : '/analytics/roles', params);
  const open = (row) => setFilters({ role: row.roleId });
  const ranked = [...(data?.rows ?? [])].filter((r) => r.uniqueCompanies).sort((a, b) => b.uniqueCompanies - a.uniqueCompanies || a.name.localeCompare(b.name));

  const columns = [
    {
      key: 'name', header: byCategory ? 'Category' : 'Role', sort: 'name', className: 'min-w-52',
      cell: (r) => (
        <button type="button" onClick={() => open(r)} className="text-left font-semibold hover:text-brand hover:underline">
          {r.name}
          {byCategory && r.roleNames.length > 1 && <span className="block text-sm font-normal text-ink-3">{r.roleNames.join(', ')}</span>}
        </button>
      ),
    },
    { key: 'unique', header: 'Unique companies', align: 'right', sort: 'uniqueCompanies', descFirst: true, cell: (r) => <strong>{number(r.uniqueCompanies)}</strong> },
    { key: 'associations', header: 'Total associations', align: 'right', sort: 'totalAssociations', descFirst: true, cell: (r) => number(r.totalAssociations) },
    ...(placementYear ? [] : [{ key: 'seasons', header: 'Company seasons', align: 'right', cell: (r) => number(r.companySeasons) }]),
    { key: 'companies', header: 'Companies', className: 'min-w-72 text-ink-2', cell: (r) => r.companies.slice(0, 4).join(', ') + (r.companies.length > 4 ? ` and ${r.companies.length - 4} more` : '') || <span className="text-ink-3">None</span> },
  ];

  return (
    <>
      <PageHeader title="Role Analytics" description={`How many companies offered each role in ${seasonLabel}. A company counts once per role, however many openings it has.`}>
        <ExportButton type="roles" params={params} />
      </PageHeader>
      <FilterBar>
        <SearchInput placeholder="Search roles, such as SDE" value={filters.search} onChange={(search) => setFilters({ search })} />
        <FilterSelect label="Eligible department" all="Open to any department" options={departmentOptions(meta).map((o) => ({ ...o, label: `Open to ${o.label}` }))} value={filters.department} onChange={(department) => setFilters({ department })} />
        <FilterSelect label="Group by" options={[{ value: 'role', label: 'Count each role' }, { value: 'category', label: 'Count by standardized category' }]} value={filters.group} onChange={(group) => setFilters({ group })} />
      </FilterBar>
      <div className="space-y-5">
        <DataTable
          caption="Companies per role" columns={columns} rowKey={(r) => r.key} rows={data?.rows} loading={fetching} error={error} onRetry={reload}
          sort={filters.sort} onSort={(sort) => setFilters({ sort })}
          empty={<EmptyState icon={BarChart3} title="No roles match">Try a different search.</EmptyState>}
        />
        {!placementYear && <p className="text-sm text-ink-3">Across all seasons, a company counts once under unique companies and once per season under company seasons.</p>}
        {data && (
          <ChartCard title={byCategory ? 'Most offered categories' : 'Most offered roles'} description="Unique companies. Select a bar to see them." table={{ headers: [byCategory ? 'Category' : 'Role', 'Companies'], rows: ranked.map((r) => [r.name, r.uniqueCompanies]) }}>
            <RankedBars data={ranked} nameKey="name" valueKey="uniqueCompanies" unit="companies" onSelect={open} />
          </ChartCard>
        )}
      </div>
      {filters.role && <RoleCompanies roleId={filters.role} byCategory={byCategory} seasonLabel={seasonLabel} params={{ placementYear, department: filters.department }} onClose={() => setFilters({ role: '' })} />}
    </>
  );
}
