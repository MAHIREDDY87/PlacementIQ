import { Change } from '../../components/analytics/Change.jsx';
import { ChartCard, TrendLines } from '../../components/analytics/Charts.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { FilterSelect } from '../../components/common/Field.jsx';
import { StatGroup } from '../../components/common/Page.jsx';
import { InsightPage } from '../../components/insights/InsightPage.jsx';
import { Provenance } from '../../components/insights/Provenance.jsx';
import { HistoryTabs } from '../../components/insights/Tabs.jsx';
import { useFilters } from '../../hooks/useFilters.js';
import { date, lpa, monthName, number, percent } from '../../utils/format.js';
import { FIGURES, figureItems, slotOrder, UNAVAILABLE } from '../../utils/insights.js';

const MEASURES = ['companiesVisited', 'openings', 'selections'];
const LINES = 4;

export default function Progress() {
  return (
    <InsightPage title="Placement History" tabs={<HistoryTabs />} url="/insights/progress" description={(s) => `Where ${s} stands against earlier seasons on the same day of the year.`}>
      {(data) => <View data={data} />}
    </InsightPage>
  );
}

function View({ data }) {
  const [filters, setFilters] = useFilters({ measure: 'selections' });
  const measure = MEASURES.includes(filters.measure) ? filters.measure : 'selections';
  const target = data.seasons.at(-1);
  const before = data.seasons.at(-2);
  // The season itself always takes the first colour, then the most recent earlier ones.
  const lines = [...data.seasons].reverse().slice(0, LINES).map((s) => ({ key: s.placementYear, label: s.placementYear, points: s.points }));
  const slots = [...new Set(lines.flatMap((l) => l.points.map((p) => p.slot)))].sort(slotOrder(lines.at(-1)?.points[0]?.slot ?? '07'));
  const rows = slots.map((slot) => ({ name: monthName(slot, 'short'), ...Object.fromEntries(lines.map((l) => [l.key, l.points.findLast((p) => p.slot === slot)?.[measure] ?? null])) }));
  const known = rows.some((r) => lines.some((l) => r[l.key] !== null));
  const cell = (key, header, format = (v) => number(v, UNAVAILABLE)) => ({ key, header, align: 'right', cell: (s) => <>{format(s.figures[key])}{s.final && !s.isTarget && !data.finished && <span className="block text-sm text-ink-3">{format(s.final[key])} by the end</span>}</> });
  return (
    <div className="space-y-5">
      <section className="panel p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-bold">{data.finished ? `${data.placementYear} is over` : `${data.elapsed}% of ${data.placementYear} has passed`}</h2><p className="text-sm text-ink-2">Counted up to {date(data.point)}</p></div>
        <div className="mt-3 h-3 overflow-hidden rounded-sm bg-line" role="progressbar" aria-label="Season passed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={data.elapsed}><div className="h-full bg-brand" style={{ width: `${data.elapsed}%` }} /></div>
      </section>
      <StatGroup title={`${data.placementYear} up to ${date(data.point)}`} columns="sm:grid-cols-3" items={figureItems(target.figures, [...MEASURES, 'studentsSelected', 'averagePackage', 'medianPackage'], { placementYear: data.placementYear })
        // These totals stop at a day, and the records page cannot, so a running season links only when both agree.
        .map(({ to, ...item }) => (data.finished ? { ...item, to } : item))} />
      {before && (
        <section className="panel p-5" aria-labelledby="since-title">
          <h2 id="since-title" className="font-bold">Against {before.placementYear} on {date(before.until)}</h2>
          <dl className="mt-3 grid gap-4 sm:grid-cols-3">
            {MEASURES.map((key) => (
              <div key={key}><dt className="text-sm text-ink-2">{FIGURES[key].label}</dt><dd className="mt-1"><strong className="text-xl">{number(target.figures[key], UNAVAILABLE)}</strong> <span className="text-ink-2">then {number(before.figures[key], 'unavailable')}</span></dd><dd className="text-sm"><Change from={before.figures[key]} to={target.figures[key]} /></dd></div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-ink-3">Being ahead in visits is not the same as being ahead in placements. Look at openings and selections too.</p>
        </section>
      )}
      <ChartCard title="How the season builds up" description="Running total at the end of each month" table={{ headers: ['Month', ...lines.map((l) => l.label)], rows: known ? rows.map((r) => [r.name, ...lines.map((l) => number(r[l.key], '–'))]) : [] }}>
        <div className="mb-3"><FilterSelect label="Measure" value={measure} onChange={(v) => setFilters({ measure: v })} options={MEASURES.map((value) => ({ value, label: FIGURES[value].label }))} /></div>
        <TrendLines data={rows} nameKey="name" series={lines} format={(v) => number(v)} />
      </ChartCard>
      <DataTable
        caption="Seasons at the same point" rows={[...data.seasons].reverse()} rowKey={(s) => s.placementYear}
        columns={[
          { key: 's', header: 'Season', cell: (s) => <><strong>{s.placementYear}</strong><span className="block text-sm whitespace-nowrap text-ink-3">up to {date(s.until)}</span></> },
          cell('companiesVisited', 'Companies'), cell('openings', 'Openings'), cell('selections', 'Selections'),
          { key: 'p', header: 'Of eligible students', align: 'right', cell: (s) => percent(s.percentage, UNAVAILABLE) },
          cell('averagePackage', 'Average package', (v) => lpa(v, UNAVAILABLE)),
        ]}
      />
      <Provenance data={data.provenance} filters={{ placementYear: data.placementYear }} />
    </div>
  );
}
