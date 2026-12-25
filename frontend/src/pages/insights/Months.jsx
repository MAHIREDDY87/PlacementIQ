import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChartCard, Columns, GroupedColumns, PlainTable, TrendLines } from '../../components/analytics/Charts.jsx';
import { IconButton } from '../../components/common/Button.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { FilterSelect } from '../../components/common/Field.jsx';
import { FilterBar, Panel, StatGroup } from '../../components/common/Page.jsx';
import { EmptyState, Loadable } from '../../components/common/States.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { CompanyCell } from '../../components/companies/CompanyCell.jsx';
import { departmentOptions } from '../../components/companies/options.js';
import { InsightPage } from '../../components/insights/InsightPage.jsx';
import { Provenance } from '../../components/insights/Provenance.jsx';
import { HistoryTabs } from '../../components/insights/Tabs.jsx';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useFilters } from '../../hooks/useFilters.js';
import { branches, date, lpa, month as shortMonth, monthLong, number, percent, shortDepartment } from '../../utils/format.js';
import { CATEGORY, FIGURES, figureItems, formatOf, recordsLink, shortFormatOf } from '../../utils/insights.js';

const COUNTS = ['companiesVisited', 'companiesRecruiting', 'openings', 'selections', 'studentsSelected', 'acceptedOffers'];
const PACKAGES = ['highestPackage', 'averagePackage', 'medianPackage', 'lowestPackage'];
const ALL = [...COUNTS, 'circuitalSelections', 'nonCircuitalSelections', ...PACKAGES];
const STATE = { upcoming: 'Not reached yet', current: 'In progress' };
const short = (v) => number(v, '–');

export default function Months() {
  const { meta } = useSeason();
  const [filters, setFilters] = useFilters({ month: '', department: '', category: '', measure: 'companiesVisited' });
  const { department, category, measure } = filters;
  return (
    <InsightPage
      title="Placement History" tabs={<HistoryTabs />} url="/insights/monthly" params={{ department, category }}
      description={(season) => `What each month of ${season} brought. Select a month to see the companies, jobs and departments behind it.`}
    >
      {(data, season) => (
        <div className="space-y-5">
          <FilterBar>
            <FilterSelect label="Department" all="All departments" options={departmentOptions(meta)} value={department} onChange={(v) => setFilters({ department: v })} />
            <FilterSelect label="Category" all="Circuital and non-circuital" options={Object.entries(CATEGORY).map(([value, label]) => ({ value, label }))} value={category} onChange={(v) => setFilters({ category: v })} />
          </FilterBar>
          <View data={data} season={season} measure={FIGURES[measure] ? measure : 'companiesVisited'} filters={{ department, category }} selected={filters.month} setFilters={setFilters} />
        </div>
      )}
    </InsightPage>
  );
}

function View({ data, season, measure, filters, selected, setFilters }) {
  const scope = { placementYear: season, ...filters };
  const rows = data.months.map((m) => ({ ...m, label: shortMonth(m.month), ...m.figures }));
  const withData = rows.some((r) => r.figures && ALL.some((key) => r[key]));
  const pick = (row) => setFilters({ month: row.month });
  const changed = data.months.filter((m) => m.closed?.changes.length);
  const cell = (key) => ({ key, header: FIGURES[key].label, align: 'right', className: 'whitespace-nowrap', cell: (r) => (FIGURES[key].money ? lpa(r[key], '–') : short(r[key])) });
  const columns = [
    { key: 'month', header: 'Month', className: 'min-w-36', cell: (r) => (
      <>
        <button type="button" aria-pressed={r.month === selected} onClick={() => pick(r)} className="font-semibold text-brand hover:underline">{monthLong(r.month)}</button>
        <span className="block text-sm text-ink-3">{STATE[r.state] ?? (r.closed ? r.closed.changes.length ? 'Closed, then changed' : 'Closed' : 'Finished')}</span>
      </>
    ) },
    ...ALL.map(cell),
  ];
  const chart = (keys) => ({ headers: ['Month', ...keys.map((k) => FIGURES[k].label)], rows: withData ? rows.map((r) => [r.label, ...keys.map((k) => (r.figures ? formatOf(k)(r[k]) : 'Not reached yet'))]) : [] });
  return (
    <>
      <StatGroup title={`Whole season, ${season}`} columns="sm:grid-cols-3 xl:grid-cols-4" items={figureItems(data.total, ALL, scope)} />
      {selected && <MonthDetail key={selected} season={season} month={selected} onClose={() => setFilters({ month: '' })} />}
      <ChartCard title={`${FIGURES[measure].label} by month`} description="Select a bar to open that month." table={chart([measure])}>
        <div className="mb-3"><FilterSelect label="Measure" value={measure} onChange={(v) => setFilters({ measure: v })} options={ALL.map((value) => ({ value, label: FIGURES[value].label }))} /></div>
        <Columns data={rows} nameKey="label" valueKey={measure} format={shortFormatOf(measure)} onSelect={pick} />
      </ChartCard>
      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="Selections by category" description="Parts of each month’s selections. Select a month to open it." table={chart(['circuitalSelections', 'nonCircuitalSelections'])}>
          <GroupedColumns stacked data={rows} nameKey="label" format={short} onSelect={pick} series={[{ key: 'circuitalSelections', label: 'Circuital' }, { key: 'nonCircuitalSelections', label: 'Non-circuital' }]} />
          {data.total.unassignedSelections > 0 && <p className="mt-2 text-sm text-ink-3">{number(data.total.unassignedSelections)} selections are in the department “Other” or have no department recorded, so they are in neither part.</p>}
        </ChartCard>
        <ChartCard title="Packages by month" description="In LPA. A gap means no package was recorded that month." table={chart(PACKAGES)}>
          <TrendLines data={rows} nameKey="label" format={(v) => lpa(v)} series={PACKAGES.map((key) => ({ key, label: FIGURES[key].label.replace(' package', '') }))} />
        </ChartCard>
      </div>
      <DataTable caption={`Months of ${season}`} columns={columns} rows={rows} rowKey={(r) => r.month} />
      {changed.length > 0 && (
        <Panel title="Changed after the month was closed" description="Figures above always come from the current records. These lines show what the closed figures were.">
          <ul className="space-y-3">
            {changed.map((m) => (
              <li key={m.month}>
                <p className="font-semibold">{monthLong(m.month)}, closed on {date(m.closed.at)}</p>
                <ul className="text-ink-2">{m.closed.changes.map((c) => <li key={c.key}>{FIGURES[c.key].label}: was {formatOf(c.key)(c.was)}, now {formatOf(c.key)(c.now)}</li>)}</ul>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Provenance data={data.provenance} filters={scope} />
    </>
  );
}

function MonthDetail({ season, month, onClose }) {
  const query = useApi('/insights/month', { placementYear: season, month });
  const top = useRef(null);
  useEffect(() => { top.current?.scrollIntoView({ block: 'nearest' }); }, []);
  const scope = { placementYear: season, month };
  return (
    <section ref={top} aria-label={monthLong(month)} className="scroll-mt-20 space-y-5 rounded-2xl bg-brand-soft/60 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{monthLong(month)}</h2>
        <IconButton label="Close this month" icon={X} onClick={onClose} />
      </div>
      <Loadable query={query}>
        {(d) => (!d.figures ? <div className="panel"><EmptyState title="This month has not been reached yet" /></div> : (
          <div className="space-y-5">
            <StatGroup columns="sm:grid-cols-3 xl:grid-cols-4" items={figureItems(d.figures, ALL, scope)} />
            <DataTable
              caption="Companies that visited" rows={d.companies} empty={<EmptyState title="No company visits recorded in this month" />}
              columns={[
                { key: 'c', header: 'Company', cell: (c) => <CompanyCell id={c._id} name={c.name} logo={c.logo} detail={date(c.visitDate)} /> },
                { key: 'j', header: 'Jobs', className: 'min-w-64', cell: (c) => (c.jobs.length ? <ul className="space-y-1">{c.jobs.map((j) => <li key={j._id}><Link className="font-medium hover:text-brand hover:underline" to={`/openings/${j._id}`}>{j.title}</Link><span className="block text-sm text-ink-3">{branches(j.eligibleBranches)}</span></li>)}</ul> : <span className="text-ink-3">None recorded</span>) },
                { key: 's', header: 'Selected so far', align: 'right', cell: (c) => number(c.selected, 'Not recorded') },
                { key: 'v', header: 'Record', cell: (c) => <StatusBadge status={c.verification} /> },
              ]}
            />
            <div className="grid items-start gap-5 xl:grid-cols-2">
              <Panel title="Roles offered">
                {d.roles.length ? <PlainTable caption="Roles offered" headers={['Role', 'Companies', 'Openings']} rows={d.roles.map((r) => [r.title, r.companies.join(', '), r.openings])} /> : <p className="text-ink-2">No jobs recorded for this month’s visits.</p>}
              </Panel>
              <Panel title="Departments" description="Selections made in this month">
                {d.departments.length ? <PlainTable caption="Departments" headers={['Department', 'Selected', 'Eligible', 'Percentage']} rows={d.departments.map((x) => [shortDepartment(x.department), number(x.selections, '–'), number(x.eligibleStudents, '–'), percent(x.percentage, '–')])} /> : <p className="text-ink-2">No eligible student counts or selections recorded.</p>}
              </Panel>
            </div>
            <p className="text-sm"><Link className="font-semibold text-brand hover:underline" to={recordsLink({ ...scope, metric: 'companies' })}>Open these records with filters</Link></p>
          </div>
        ))}
      </Loadable>
    </section>
  );
}
