import { Link } from 'react-router-dom';
import { Change } from '../../components/analytics/Change.jsx';
import { ChartCard, GroupedColumns, TrendLines } from '../../components/analytics/Charts.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { FilterSelect } from '../../components/common/Field.jsx';
import { FilterBar, PageHeader, Panel } from '../../components/common/Page.jsx';
import { EmptyState, Loadable, Skeleton } from '../../components/common/States.jsx';
import { departmentOptions } from '../../components/companies/options.js';
import { OfficialComparison } from '../../components/insights/OfficialComparison.jsx';
import { Provenance } from '../../components/insights/Provenance.jsx';
import { HistoryTabs } from '../../components/insights/Tabs.jsx';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useFilters } from '../../hooks/useFilters.js';
import { useInsightSeason } from '../../hooks/useInsightSeason.js';
import { monthLong, monthName, number, percent, shortDepartment } from '../../utils/format.js';
import { FIGURES, formatOf, recordsLink, shortFormatOf, slotOrder } from '../../utils/insights.js';

const COUNTS = ['companiesVisited', 'companiesRecruiting', 'openings', 'selections', 'circuitalSelections', 'nonCircuitalSelections'];
const PACKAGES = ['highestPackage', 'averagePackage', 'medianPackage', 'lowestPackage'];
const KEYS = [...COUNTS.slice(0, 4), 'studentsSelected', 'acceptedOffers', ...COUNTS.slice(4), ...PACKAGES];
const MONTHS = ['07', '08', '09', '10', '11', '12', '01', '02', '03', '04', '05', '06'].map((value) => ({ value, label: monthName(value) }));

export default function Compare() {
  const { meta, loading } = useSeason();
  const { season, seasons } = useInsightSeason();
  const official = useApi('/official-reports');
  const reports = official.data?.items ?? [];
  const years = [...new Set([...seasons.map((s) => s.name), ...reports.map((r) => r.placementYear)])].filter((y) => /^\d{4}-\d{2}$/.test(y)).sort().reverse();
  const [filters, setFilters] = useFilters({ first: '', second: '', month: '', department: '', measure: 'selections' });
  const second = filters.second || season || years[0] || '';
  const first = filters.first || years.find((y) => y < second) || years.find((y) => y !== second) || '';
  const query = useApi(first && second && !loading ? '/insights/compare' : null, { first, second, month: filters.month, department: filters.department });
  const ready = !loading && (official.data || official.error);
  return (
    <>
      <PageHeader title="Placement History" description="Two seasons side by side, for the whole season or for the same month in each." />
      <HistoryTabs />
      {ready && years.length < 2 ? <div className="panel"><EmptyState title="Two seasons are needed to compare">Your college has {years.length || 'no'} {years.length === 1 ? 'season' : 'seasons'} here so far.</EmptyState></div> : (
        <div className="space-y-5">
          <FilterBar>
            <FilterSelect label="First season" options={years} value={first} onChange={(v) => setFilters({ first: v })} />
            <span className="text-ink-2">with</span>
            <FilterSelect label="Second season" options={years} value={second} onChange={(v) => setFilters({ second: v })} />
            <FilterSelect label="Month" all="Whole season" options={MONTHS} value={filters.month} onChange={(v) => setFilters({ month: v })} />
            <FilterSelect label="Department" all="All departments" options={departmentOptions(meta)} value={filters.department} onChange={(v) => setFilters({ department: v })} />
          </FilterBar>
          <Loadable query={query} skeleton={<div className="space-y-5"><Skeleton className="h-64" /><Skeleton className="h-72" /></div>}>
            {({ sides }) => <Sides sides={sides} department={filters.department} measure={KEYS.includes(filters.measure) ? filters.measure : 'selections'} setFilters={setFilters} />}
          </Loadable>
          <OfficialComparison reports={reports} years={[first, second]} />
        </div>
      )}
    </>
  );
}

const nameOf = (side) => (side.month ? monthLong(side.month) : side.placementYear);

/** Plain statements about the two sides. None of them says which season was better. */
function readingNotes([a, b]) {
  const [x, y] = [a.figures, b.figures];
  const notes = [];
  [a, b].forEach((s) => {
    if (s.upcoming) notes.push(`${nameOf(s)} has not been reached yet.`);
    else if (s.running) notes.push(`${s.placementYear} is still running, so its figures can grow.`);
  });
  const rose = (key) => x && y && x[key] !== null && y[key] !== null && y[key] > x[key];
  const known = (key) => x && y && x[key] !== null && y[key] !== null;
  if (rose('companiesVisited') && known('openings') && !rose('openings')) notes.push(`More companies visited in ${nameOf(b)}, but they did not bring more openings.`);
  if (rose('companiesVisited') && known('selections') && !rose('selections')) notes.push(`More companies visited in ${nameOf(b)}, but selections did not rise.`);
  if (!known('selections')) notes.push('Selections are not recorded for both sides, so outcomes cannot be compared yet.');
  notes.push('A higher number of companies does not by itself mean a better season. Read it with openings, selections and eligible students.');
  return notes;
}

function Sides({ sides, department, measure, setFilters }) {
  const [a, b] = sides;
  if (sides.every((s) => !s.provenance.records && !s.provenance.lastUpdated)) {
    return <Panel title="Month, opening and company figures: data unavailable"><p className="text-ink-2">No companies are recorded here for {a.placementYear} or {b.placementYear}{sides.some((s) => s.month) && ' in this month'}. They appear once your placement cell adds or imports them. Yearly results your college published are shown below when there are any.</p></Panel>;
  }
  const running = sides.some((s) => s.running || s.upcoming);
  const link = (side, key) => recordsLink({ placementYear: side.placementYear, month: side.month, department, ...FIGURES[key].records });
  const grouped = (keys) => keys.map((key) => ({ name: FIGURES[key].label.replace(' package', '').replace('Companies visited', 'Visited').replace('Actively recruiting', 'Recruiting').replace(' selections', ''), first: a.figures?.[key] ?? null, second: b.figures?.[key] ?? null }));
  const table = (keys) => ({ headers: ['Measure', nameOf(a), nameOf(b)], rows: keys.some((k) => (a.figures?.[k] ?? b.figures?.[k] ?? null) !== null) ? keys.map((k) => [FIGURES[k].label, ...sides.map((s) => formatOf(k)(s.figures?.[k]))]) : [] });
  const series = [{ key: 'first', label: nameOf(a) }, { key: 'second', label: nameOf(b) }];
  const slots = [...new Set(sides.flatMap((s) => s.months.map((m) => m.slot)))].sort(slotOrder(a.months[0]?.slot ?? '07'));
  const at = (side, slot) => side.months.find((m) => m.slot === slot)?.figures?.[measure] ?? null;
  const trend = slots.map((slot) => ({ name: monthName(slot, 'short'), first: at(a, slot), second: at(b, slot) }));
  const names = [...new Set(sides.flatMap((s) => s.departments.map((d) => d.department)))].sort();
  const departments = names.map((name) => ({ name, a: a.departments.find((d) => d.department === name), b: b.departments.find((d) => d.department === name) }));
  return (
    <div className="space-y-5">
      <section className="panel overflow-hidden" aria-labelledby="cards-title">
        <h2 id="cards-title" className="px-5 pt-4 font-bold">{nameOf(a)} and {nameOf(b)}</h2>
        <ul className="mt-3 grid grid-cols-2 gap-px border-t border-line sm:grid-cols-3 lg:grid-cols-4">
          {KEYS.map((key) => (
            <li key={key} title={FIGURES[key].help} className="px-5 py-4 shadow-[1px_1px_0_0_var(--color-line)]">
              <p className="text-sm text-ink-2">{FIGURES[key].label}</p>
              {[b, a].map((side, i) => {
                const value = side.figures?.[key] ?? null;
                const text = side.figures?.packagesHidden && FIGURES[key].money ? 'Not shown' : formatOf(key)(value);
                return (
                  <p key={i} className={i ? 'text-sm text-ink-2' : `mt-1 font-bold tracking-tight ${value === null ? 'text-ink-3' : 'text-xl'}`}>
                    {i > 0 && `${nameOf(side)}: `}
                    {value === null ? text : <Link to={link(side, key)} aria-label={`${FIGURES[key].label} in ${nameOf(side)}: ${text}. See the records`} className="underline decoration-line-strong underline-offset-4 hover:text-brand">{text}</Link>}
                  </p>
                );
              })}
              <p className="mt-1.5 text-sm"><Change from={a.figures?.[key] ?? null} to={b.figures?.[key] ?? null} running={running} /></p>
            </li>
          ))}
        </ul>
      </section>
      <Panel title="How to read this">
        <ul className="list-disc space-y-1 pl-5 text-ink-2">{readingNotes(sides).map((n) => <li key={n}>{n}</li>)}</ul>
        {running && <Link to="/history/progress" className="mt-3 inline-block font-semibold text-brand hover:underline">Compare both at the same point of the season</Link>}
      </Panel>
      <div className="grid gap-5 xl:grid-cols-2">
        <ChartCard title="Activity and selections" table={table(COUNTS)}><GroupedColumns data={grouped(COUNTS)} nameKey="name" series={series} format={(v) => number(v, '')} height={280} /></ChartCard>
        <ChartCard title="Packages, in LPA" table={table(PACKAGES)}><GroupedColumns data={grouped(PACKAGES)} nameKey="name" series={series} format={(v) => number(v, '')} height={280} /></ChartCard>
      </div>
      <ChartCard title="Month by month" description="The same months of both seasons on one scale. A gap means no figure." table={{ headers: ['Month', a.placementYear, b.placementYear], rows: trend.some((t) => t.first !== null || t.second !== null) ? trend.map((t) => [t.name, formatOf(measure)(t.first), formatOf(measure)(t.second)]) : [] }}>
        <div className="mb-3"><FilterSelect label="Measure" value={measure} onChange={(v) => setFilters({ measure: v })} options={KEYS.map((value) => ({ value, label: FIGURES[value].label }))} /></div>
        <TrendLines data={trend} nameKey="name" format={shortFormatOf(measure)} series={[{ key: 'first', label: a.placementYear }, { key: 'second', label: b.placementYear }]} />
      </ChartCard>
      {departments.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">Department placement percentage</h2>
          <DataTable
            caption="Departments compared" rows={departments} rowKey={(d) => d.name}
            columns={[
              { key: 'name', header: 'Department', className: 'min-w-52 font-semibold', cell: (d) => shortDepartment(d.name) },
              ...[['a', a], ['b', b]].map(([k, side]) => ({ key: k, header: nameOf(side), align: 'right', className: 'whitespace-nowrap', cell: (d) => <><strong>{percent(d[k]?.percentage ?? null, 'Data unavailable')}</strong>{d[k] && <span className="block text-sm text-ink-3">{number(d[k].selections, 'unknown')} selected, {number(d[k].eligibleStudents, 'unknown')} eligible</span>}</> })),
              { key: 'change', header: 'Change', align: 'right', cell: (d) => <Change points running={running} from={d.a?.percentage ?? null} to={d.b?.percentage ?? null} /> },
            ]}
          />
        </section>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-2">
        {sides.map((s, i) => <Provenance key={i} title={`Source of the ${nameOf(s)} figures`} data={s.provenance} filters={{ placementYear: s.placementYear, month: s.month, department }} />)}
      </div>
    </div>
  );
}
