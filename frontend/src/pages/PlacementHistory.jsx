import { TrendingDown, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { ChartCard, SeasonComparison } from '../components/analytics/Charts.jsx';
import { FilterSelect } from '../components/common/Field.jsx';
import { ExportButton, PageHeader, Panel } from '../components/common/Page.jsx';
import { EmptyState, Loadable, Skeleton } from '../components/common/States.jsx';
import { useApi } from '../hooks/useApi.js';
import { isActiveDepartment, lpa, number, percent, shortDepartment } from '../utils/format.js';
import { HISTORY_ROWS, SEASON_METRICS } from '../utils/metrics.js';

const DEPARTMENT_METRICS = {
  placementPercentage: { label: 'Placement percentage', format: (v) => percent(v, '–') },
  uniqueStudentsPlaced: { label: 'Students placed', format: (v) => number(v, '–') },
  averagePackage: { label: 'Average package', format: (v) => lpa(v, '–') },
};

/** `running` seasons are incomplete, so a lower total is not shown as a decline. */
function Change({ from, to, points, running }) {
  if (from === null || to === null || from === undefined) return <span className="text-ink-3">–</span>;
  const diff = Math.round((to - from) * 10) / 10;
  if (!diff) return <span className="text-ink-2">No change</span>;
  const Icon = diff > 0 ? TrendingUp : TrendingDown;
  return <span className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${running ? 'text-ink-2' : diff > 0 ? 'text-good' : 'text-bad'}`}>{!running && <Icon className="size-4" aria-hidden />}{diff > 0 ? '+' : '−'}{number(Math.abs(diff))}{points && ' points'}</span>;
}

/** rows: [{ label, values, render, points }], one value per season */
function SeasonTable({ caption, first, seasons, rows }) {
  const running = seasons.at(-1).isActive;
  const cell = 'px-3 py-2.5 text-right tabular-nums whitespace-nowrap';
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-sm text-ink-2">
            <th scope="col" className="py-2 pr-3 font-semibold">{first}</th>
            {seasons.map((s) => <th key={s.season} scope="col" className="px-3 py-2 text-right font-semibold whitespace-nowrap">{s.season}{s.isActive && <span className="block font-normal text-ink-3">in progress</span>}</th>)}
            <th scope="col" className="py-2 pl-3 text-right font-semibold whitespace-nowrap">{running ? 'Difference so far' : 'Latest change'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-b border-line last:border-0">
              <th scope="row" className="min-w-44 py-2.5 pr-3 font-medium">{r.label}</th>
              {r.values.map((v, i) => <td key={seasons[i].season} className={cell}>{r.render(v)}</td>)}
              <td className="py-2.5 pl-3 text-right"><Change from={r.values.at(-2)} to={r.values.at(-1)} points={r.points} running={running} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PlacementHistory() {
  const query = useApi('/analytics/placement-years');
  return (
    <>
      <PageHeader title="Placement History" description="Every season measured the same way, side by side."><ExportButton type="history" /></PageHeader>
      <Loadable query={query} skeleton={<div className="space-y-5"><Skeleton className="h-64" /><Skeleton className="h-80" /></div>}>
        {({ items }) => (items.length ? <HistoryView seasons={items} /> : <div className="panel"><EmptyState title="No placement seasons yet" /></div>)}
      </Loadable>
    </>
  );
}

function HistoryView({ seasons }) {
  const [metric, setMetric] = useState('placementPercentage');
  const departments = seasons[0].departments.map((d) => d.department).filter((name) => seasons.some((s) => isActiveDepartment(s.departments.find((d) => d.department === name))));
  const roles = [...new Set(seasons.flatMap((s) => s.roles.map((r) => r.role)))]
    .map((role) => ({ label: role, values: seasons.map((s) => s.roles.find((r) => r.role === role)?.uniqueCompanies ?? 0), render: (v) => v }))
    .sort((a, b) => b.values.at(-1) - a.values.at(-1) || a.label.localeCompare(b.label));
  return (
    <div className="space-y-5">
      <ChartCard title="Trends" table={{ headers: ['Season', ...SEASON_METRICS.map((m) => m.label)], rows: seasons.map((s) => [s.season, ...SEASON_METRICS.map((m) => (m.format ? m.format(s[m.key]) : number(s[m.key])))]) }}>
        <SeasonComparison seasons={seasons} metrics={SEASON_METRICS} />
      </ChartCard>
      <Panel title="All measures" description={seasons.at(-1).isActive ? 'The current season is still running, so its totals will grow.' : undefined}>
        <SeasonTable caption="Season comparison" first="Measure" seasons={seasons} rows={HISTORY_ROWS.map((m) => ({ label: m.label, points: m.points, values: seasons.map((s) => s[m.key]), render: (v) => (m.format ?? number)(v) }))} />
      </Panel>
      <Panel title="Departments" actions={<FilterSelect label="Measure" value={metric} onChange={setMetric} options={Object.entries(DEPARTMENT_METRICS).map(([value, m]) => ({ value, label: m.label }))} />}>
        <SeasonTable caption="Department comparison" first="Department" seasons={seasons} rows={departments.map((name) => ({ label: shortDepartment(name), points: metric === 'placementPercentage', values: seasons.map((s) => s.departments.find((d) => d.department === name)[metric]), render: DEPARTMENT_METRICS[metric].format }))} />
      </Panel>
      <Panel title="Roles becoming more or less common" description="Unique companies offering each role">
        <SeasonTable caption="Role comparison" first="Role" seasons={seasons} rows={roles} />
      </Panel>
    </div>
  );
}
