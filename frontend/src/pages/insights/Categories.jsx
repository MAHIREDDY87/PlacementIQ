import { ChartCard, GroupedColumns } from '../../components/analytics/Charts.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { PageHeader, Panel, StatGroup } from '../../components/common/Page.jsx';
import { EmptyState, Loadable, Skeleton } from '../../components/common/States.jsx';
import { Link } from 'react-router-dom';
import { Provenance } from '../../components/insights/Provenance.jsx';
import { DepartmentTabs } from '../../components/insights/Tabs.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { lpa, number, percent, shortDepartment } from '../../utils/format.js';
import { CATEGORY, FIGURES, figureItems, recordsLink, UNAVAILABLE } from '../../utils/insights.js';

const KEYS = ['companiesVisited', 'openings', 'selections', 'averagePackage', 'highestPackage', 'medianPackage'];
const count = (v) => number(v, UNAVAILABLE);

export default function Categories() {
  const { placementYear, seasonLabel, loading } = useSeason();
  const query = useApi(loading ? null : '/insights/categories', { placementYear });
  return (
    <>
      <PageHeader title="Department Analytics" description={`Which departments the companies of ${seasonLabel} recruited, worked out from who each opening accepts.`} />
      <DepartmentTabs />
      <Loadable query={query} skeleton={<div className="space-y-5"><Skeleton className="h-44" /><Skeleton className="h-72" /></div>}>{(data) => <View data={data} scope={{ placementYear }} />}</Loadable>
    </>
  );
}

function View({ data, scope }) {
  const { isAdmin } = useAuth();
  const { companies, groups } = data;
  const link = (filters) => recordsLink({ ...scope, ...filters });
  const only = (key) => (companies && groups[key].companiesVisited !== null ? groups[key].companiesVisited - companies.both : null);
  const rows = (keys) => keys.map((key) => ({ name: FIGURES[key].label, circuital: groups.circuital[key], nonCircuital: groups.nonCircuital[key] }));
  const series = Object.entries(CATEGORY).map(([key, label]) => ({ key, label }));
  const table = (keys, format) => ({ headers: ['Measure', ...Object.values(CATEGORY)], rows: rows(keys).filter((r) => r.circuital !== null || r.nonCircuital !== null).map((r) => [r.name, format(r.circuital), format(r.nonCircuital)]) });
  return (
    <div className="space-y-5">
      <StatGroup
        title="Companies by who could apply" columns="sm:grid-cols-3 xl:grid-cols-5"
        items={[
          { label: 'All companies visited', value: count(companies?.total), unavailable: !companies, hint: 'Each counted once', to: link({ metric: 'companies' }) },
          { label: 'Circuital only', value: count(only('circuital')), unavailable: only('circuital') === null, to: link({ metric: 'companies', category: 'circuitalOnly' }) },
          { label: 'Non-circuital only', value: count(only('nonCircuital')), unavailable: only('nonCircuital') === null, to: link({ metric: 'companies', category: 'nonCircuitalOnly' }) },
          { label: 'Both categories', value: count(companies?.both), unavailable: !companies, to: link({ metric: 'companies', category: 'both' }) },
          { label: 'No openings recorded', value: count(companies?.withoutJobs), unavailable: !companies, hint: 'Category not known' },
        ]}
      />
      <div className="grid gap-5 xl:grid-cols-2">
        {Object.entries(CATEGORY).map(([key, label]) => <StatGroup key={key} title={`${label} departments`} columns="sm:grid-cols-3" items={figureItems(groups[key], KEYS, { ...scope, category: key }).map((item) => (item.label === 'Companies visited' ? { ...item, label: 'Companies hiring', hint: 'Including those open to both' } : item))} />)}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="Companies, openings and selections" description="A company or opening for both categories appears in both bars." table={table(['companiesVisited', 'openings', 'selections'], count)}><GroupedColumns data={rows(['companiesVisited', 'openings', 'selections'])} nameKey="name" series={series} format={(v) => number(v, '')} /></ChartCard>
        <ChartCard title="Packages, in LPA" table={table(['averagePackage', 'medianPackage', 'highestPackage'], (v) => lpa(v, UNAVAILABLE))}><GroupedColumns data={rows(['averagePackage', 'medianPackage', 'highestPackage'])} nameKey="name" series={series} format={(v) => number(v, '')} /></ChartCard>
      </div>
      <DataTable
        caption="Departments" rows={data.departments} rowKey={(d) => d.department} empty={<EmptyState title="No department data yet">Departments appear once eligible students or selections are recorded.</EmptyState>}
        columns={[
          { key: 'd', header: 'Department', className: 'min-w-52 font-semibold', cell: (d) => shortDepartment(d.department) },
          { key: 'g', header: 'Category', className: 'whitespace-nowrap', cell: (d) => CATEGORY[d.group] ?? 'Neither' },
          { key: 'o', header: 'Openings', align: 'right', cell: (d) => (d.openings ? <Link className="font-semibold text-brand hover:underline" to={link({ metric: 'openings', department: d.department })}>{d.openings}</Link> : number(d.openings, '–')) },
          { key: 's', header: 'Selected', align: 'right', cell: (d) => (d.selections ? <Link className="font-semibold text-brand hover:underline" to={link({ metric: 'selections', department: d.department })}>{d.selections}</Link> : number(d.selections, '–')) },
          { key: 'e', header: 'Eligible', align: 'right', cell: (d) => number(d.eligibleStudents, 'Not recorded') },
          { key: 'p', header: 'Percentage', align: 'right', cell: (d) => <strong>{percent(d.percentage, UNAVAILABLE)}</strong> },
        ]}
      />
      {data.unassignedSelections > 0 && <p className="text-sm text-ink-2">{number(data.unassignedSelections)} selections are in the department “Other” or have no department recorded. They count for the college but in neither category.</p>}
      <Panel title="How departments are grouped" description={data.grouping.isDefault ? 'The usual circuital branches are used until your placement cell sets its own list.' : 'Set by your placement cell.'} actions={isAdmin && <Link className="text-sm font-semibold text-brand hover:underline" to="/admin/data">Change the grouping</Link>}>
        <p><strong>Circuital:</strong> {data.grouping.circuital.map(shortDepartment).join(', ') || 'none'}.</p>
        <p className="mt-1 text-ink-2">Every other department is non-circuital. A company’s category comes from the departments its openings accept, so one company can be open to both.</p>
      </Panel>
      <Provenance data={data.provenance} filters={scope} />
    </div>
  );
}
