import { BarChart3 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ChartCard, RankedBars } from '../components/analytics/Charts.jsx';
import { Button } from '../components/common/Button.jsx';
import { DataTable } from '../components/common/DataTable.jsx';
import { FilterSelect, SearchInput } from '../components/common/Field.jsx';
import { ExportButton, FilterBar, PageHeader } from '../components/common/Page.jsx';
import { EmptyState } from '../components/common/States.jsx';
import { departmentOptions } from '../components/companies/options.js';
import { RoleCompanies } from '../components/roles/RoleCompanies.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { useFilters } from '../hooks/useFilters.js';
import { number } from '../utils/format.js';

/** What the college's latest report says about kinds of work, for seasons without company records. */
function OfficialSectors() {
  const { data } = useApi('/official-reports');
  const report = data?.items.find((r) => r.sectors?.length);
  if (!report) return null;
  const rows = [...report.sectors].sort((a, b) => b.placed - a.placed);
  return (
    <ChartCard title={`Kinds of work students were placed in, ${report.placementYear}`} description="Students placed, from the college's official placement report. The report does not name companies or job titles." table={{ headers: ['Sector', 'Students'], rows: rows.map((r) => [r.name, r.placed]) }}>
      <RankedBars data={rows} nameKey="name" valueKey="placed" unit="students" />
      <a href={report.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-brand hover:underline">Read the official report</a>
    </ChartCard>
  );
}

export default function RoleAnalytics() {
  const { placementYear, seasonLabel, meta, loading } = useSeason();
  const { isAdmin } = useAuth();
  const [filters, setFilters] = useFilters({ search: '', department: '', group: 'title', sort: '-uniqueCompanies', role: '' });
  const byCategory = filters.group === 'category';
  const byTitle = filters.group === 'title';
  const noun = byCategory ? 'Category' : byTitle ? 'Job title' : 'Role';
  const filtered = Boolean(filters.search || filters.department);
  const params = { placementYear, department: filters.department, groupBy: filters.group, search: filters.search, sort: filters.sort };
  const { data, error, loading: fetching, reload } = useApi(loading ? null : '/analytics/roles', params);
  const navigate = useNavigate();
  // A title leads to its openings. Roles and categories cover several titles, so they open a list.
  const open = (row) => (byTitle ? navigate(`/openings?${new URLSearchParams({ search: row.name, ...(filters.department && { department: filters.department }) })}`) : setFilters({ role: row.roleId }));
  const ranked = [...(data?.rows ?? [])].filter((r) => r.uniqueCompanies).sort((a, b) => b.uniqueCompanies - a.uniqueCompanies || a.name.localeCompare(b.name));

  const columns = [
    {
      key: 'name', header: noun, sort: 'name', className: 'min-w-52',
      cell: (r) => (
        <button type="button" onClick={() => open(r)} className="text-left font-semibold hover:text-brand hover:underline">
          {r.name}
          {!byTitle && r.titles.some((t) => t !== r.name) && <span className="block text-sm font-normal text-ink-3">{r.titles.join(', ')}</span>}
        </button>
      ),
    },
    { key: 'unique', header: 'Unique companies', align: 'right', sort: 'uniqueCompanies', descFirst: true, cell: (r) => <strong>{number(r.uniqueCompanies)}</strong> },
    { key: 'associations', header: 'Openings', align: 'right', sort: 'totalAssociations', descFirst: true, cell: (r) => number(r.totalAssociations) },
    ...(placementYear ? [] : [{ key: 'seasons', header: 'Company seasons', align: 'right', cell: (r) => number(r.companySeasons) }]),
    { key: 'companies', header: 'Companies', className: 'min-w-72 text-ink-2', cell: (r) => r.companies.slice(0, 4).join(', ') + (r.companies.length > 4 ? ` and ${r.companies.length - 4} more` : '') || <span className="text-ink-3">None</span> },
  ];

  return (
    <>
      <PageHeader title="Role Analytics" description={`Jobs that companies brought to campus in ${seasonLabel}, under the titles they used.`}>
        <ExportButton type="roles" params={params} />
      </PageHeader>
      <FilterBar>
        <SearchInput placeholder="Search job titles" value={filters.search} onChange={(search) => setFilters({ search })} />
        <FilterSelect label="Eligible department" all="Open to any department" options={departmentOptions(meta).map((o) => ({ ...o, label: `Open to ${o.label}` }))} value={filters.department} onChange={(department) => setFilters({ department })} />
        <FilterSelect label="Group by" options={[{ value: 'title', label: 'By official job title' }, { value: 'role', label: 'Similar titles together' }, { value: 'category', label: 'By kind of work' }]} value={filters.group} onChange={(group) => setFilters({ group })} />
      </FilterBar>
      <div className="space-y-5">
        <DataTable
          caption="Companies per role" columns={columns} rowKey={(r) => r.key} rows={data?.rows} loading={fetching} error={error} onRetry={reload}
          sort={filters.sort} onSort={(sort) => setFilters({ sort })}
          empty={filtered ? <EmptyState icon={BarChart3} title="No jobs match">Try a different search or department.</EmptyState> : (
            <EmptyState icon={BarChart3} title={placementYear ? `No company jobs recorded for ${seasonLabel} yet` : 'No company jobs recorded yet'} action={isAdmin && <Button to="/admin/import" variant="secondary">Import a company sheet</Button>}>
              {isAdmin ? 'Import the placement sheet, or add openings on a company’s page.' : 'Jobs appear here as soon as your placement cell adds the companies.'}
            </EmptyState>
          )}
        />
        {!placementYear && <p className="text-sm text-ink-3">Across all seasons, a company counts once under unique companies and once per season under company seasons.</p>}
        {data && !data.rows.length && !filtered && <OfficialSectors />}
        {ranked.length > 0 && (
          <ChartCard title="Offered by the most companies" description="Unique companies. Select a bar to see the jobs." table={{ headers: [noun, 'Companies'], rows: ranked.map((r) => [r.name, r.uniqueCompanies]) }}>
            <RankedBars data={ranked.slice(0, 15)} nameKey="name" valueKey="uniqueCompanies" unit="companies" onSelect={open} />
          </ChartCard>
        )}
      </div>
      {filters.role && <RoleCompanies roleId={filters.role} byCategory={byCategory} seasonLabel={seasonLabel} params={{ placementYear, department: filters.department }} onClose={() => setFilters({ role: '' })} />}
    </>
  );
}
