import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Change } from '../../components/analytics/Change.jsx';
import { ChartCard, GroupedColumns } from '../../components/analytics/Charts.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { FilterSelect } from '../../components/common/Field.jsx';
import { FilterBar, PageHeader, Panel } from '../../components/common/Page.jsx';
import { EmptyState, Loadable, Skeleton } from '../../components/common/States.jsx';
import { Provenance } from '../../components/insights/Provenance.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useFilters } from '../../hooks/useFilters.js';
import { officialGroups } from '../../utils/circuital.js';
import { date, monthLong, monthName, number, percent } from '../../utils/format.js';
import { UNAVAILABLE } from '../../utils/insights.js';
import { mainProgramme } from '../../utils/official.js';

const MONTHS = ['07', '08', '09', '10', '11', '12', '01', '02', '03', '04', '05', '06'].map((value) => ({ value, label: monthName(value) }));
const MEASURES = [
  ['companiesVisited', 'Companies onboarded', 'Companies whose drive started, by visit date'], ['selections', 'Total selected', 'Verified offers and published results'],
  ['circuitalSelections', 'Circuital selected', 'From circuital branches'], ['nonCircuitalSelections', 'Non-circuital selected', 'From all other branches'],
];
const thisMonth = String(new Date().getMonth() + 1).padStart(2, '0');
const periodOf = (s) => (s.from === s.to ? monthLong(s.from) : `${monthLong(s.from)} to ${monthLong(s.to)}`);
const show = (v) => number(v, UNAVAILABLE);

export default function SamePeriod() {
  const [filters, setFilters] = useFilters({ from: thisMonth, to: '', sameDay: 'true', now: '', before: '' });
  const query = useApi('/insights/same-period', { from: filters.from, to: filters.to, sameDay: filters.sameDay });
  const after = MONTHS.slice(MONTHS.findIndex((m) => m.value === filters.from) + 1);
  return (
    <>
      <PageHeader title="Same Period" description="The same months of this year and earlier years, side by side: companies onboarded and students selected." />
      <FilterBar>
        <FilterSelect label="Month" options={MONTHS} value={filters.from} onChange={(from) => setFilters({ from, to: '' })} />
        {after.length > 0 && <><span className="text-ink-2">to</span><FilterSelect label="Last month" all="only this month" options={after} value={filters.to} onChange={(to) => setFilters({ to })} /></>}
      </FilterBar>
      <div className="space-y-5">
        <Loadable query={query} skeleton={<div className="space-y-5"><Skeleton className="h-52" /><Skeleton className="h-72" /></div>}>
          {(data) => (data.seasons.some((s) => s.provenance.records) ? <Recorded data={data} filters={filters} setFilters={setFilters} /> : <NothingRecorded filters={filters} />)}
        </Loadable>
        <WholeYears />
      </div>
    </>
  );
}

function NothingRecorded({ filters }) {
  const { isAdmin } = useAuth();
  const period = filters.to ? `${monthName(filters.from)} to ${monthName(filters.to)}` : monthName(filters.from);
  return (
    <div className="panel">
      <EmptyState title={`Data unavailable for ${period}`} action={isAdmin && <Link to="/admin/import" className="font-semibold text-brand hover:underline">Import a company sheet</Link>}>
        No company of this period is recorded for any season. Colleges publish yearly totals only, so monthly figures appear once your placement cell adds company visits and selections.
      </EmptyState>
    </div>
  );
}

function Recorded({ data, filters, setFilters }) {
  const names = data.seasons.map((s) => s.placementYear);
  // The newest season that has reached the period, against the one before it.
  const now = data.seasons.find((s) => s.placementYear === filters.now) ?? data.seasons.find((s) => !s.upcoming) ?? data.seasons[0];
  const before = data.seasons.find((s) => s.placementYear === filters.before && s !== now) ?? data.seasons.find((s) => s.placementYear < now.placementYear);
  const pair = [before, now].filter(Boolean);
  const chart = MEASURES.map(([key, label]) => ({ name: label.replace('Companies onboarded', 'Companies'), first: before?.figures?.[key] ?? null, second: now.figures?.[key] ?? null }));
  const unassigned = now.figures?.unassignedSelections || before?.figures?.unassignedSelections;
  return (
    <div className="space-y-5">
      <FilterBar>
        <FilterSelect label="This season" options={names} value={now.placementYear} onChange={(v) => setFilters({ now: v })} />
        {before && <><span className="text-ink-2">against</span><FilterSelect label="Earlier season" options={names.filter((n) => n !== now.placementYear)} value={before.placementYear} onChange={(v) => setFilters({ before: v })} /></>}
        {data.canCut && (
          <label className="flex items-center gap-2 sm:ml-2">
            <input type="checkbox" className="size-4 accent-brand" checked={data.cut} onChange={(e) => setFilters({ sameDay: String(e.target.checked) })} />
            Count every year only up to {new Date(data.today).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' })}
          </label>
        )}
      </FilterBar>
      <section className="panel overflow-hidden" aria-labelledby="period-title">
        <div className="px-5 pt-4">
          <h2 id="period-title" className="font-bold">{before ? `${periodOf(before)} and ${periodOf(now)}` : periodOf(now)}</h2>
          {data.canCut && !data.cut && <p className="text-sm text-warn">This period is still running, so its figures can grow.</p>}
          {now.upcoming && <p className="text-sm text-ink-2">{periodOf(now)} has not been reached yet.</p>}
        </div>
        <dl className="mt-3 grid gap-px border-t border-line sm:grid-cols-2 xl:grid-cols-4">
          {MEASURES.map(([key, label, hint]) => (
            <div key={key} className="px-5 py-4 shadow-[1px_1px_0_0_var(--color-line)]">
              <dt className="font-semibold">{label}<span className="block text-sm font-normal text-ink-3">{hint}</span></dt>
              <dd className="mt-3 flex items-end gap-6">
                {pair.map((s) => (
                  <span key={s.placementYear}><span className="block text-sm text-ink-2">{s.placementYear}</span><span className={`font-bold ${s.figures?.[key] == null ? 'text-ink-3' : `text-[1.75rem] leading-tight ${s === now ? '' : 'text-ink-2'}`}`}>{show(s.figures?.[key])}</span></span>
                ))}
              </dd>
              {before && <dd className="mt-2 text-sm"><Change from={before.figures?.[key] ?? null} to={now.figures?.[key] ?? null} running={data.canCut && !data.cut} /></dd>}
            </div>
          ))}
        </dl>
        {unassigned > 0 && <p className="border-t border-line px-5 py-3 text-sm text-ink-3">Some selections have no department recorded, or “Other”. They are in the total but in neither branch group.</p>}
      </section>
      <div className="grid items-start gap-5 xl:grid-cols-[1.3fr_1fr]">
        <ChartCard title="Side by side" table={{ headers: ['Measure', ...pair.map((s) => s.placementYear)], rows: MEASURES.map(([key, label]) => [label, ...pair.map((s) => show(s.figures?.[key]))]) }}>
          <GroupedColumns data={chart} nameKey="name" height={280} format={(v) => number(v, '')} series={[before && { key: 'first', label: before.placementYear }, { key: 'second', label: now.placementYear }].filter(Boolean)} />
        </ChartCard>
        <DataTable
          caption="The same period in every season" rows={data.seasons} rowKey={(s) => s.placementYear}
          columns={[
            { key: 's', header: 'Season', cell: (s) => <><strong className="whitespace-nowrap">{s.placementYear}</strong>{s.until && <span className="block text-sm whitespace-nowrap text-ink-3">to {date(s.until)}</span>}</> },
            ...[['companiesVisited', 'Companies'], ['selections', 'Selected'], ['circuitalSelections', 'Circuital'], ['nonCircuitalSelections', 'Non-circuital']].map(([key, header]) => ({ key, header, align: 'right', cell: (s) => number(s.figures?.[key], s.upcoming ? 'Not yet' : '–') })),
          ]}
        />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {[...pair].reverse().map((s) => <Onboarded key={s.placementYear} season={s} />)}
      </div>
      <Provenance title={`Where the ${now.placementYear} data comes from`} data={now.provenance} filters={{ placementYear: now.placementYear }} />
    </div>
  );
}

const FIRST = 8;
function Onboarded({ season }) {
  const [all, setAll] = useState(false);
  const list = all ? season.companies : season.companies.slice(0, FIRST);
  return (
    <Panel title={`Companies onboarded, ${periodOf(season)}`} description={season.until ? `Up to ${date(season.until)}` : undefined}>
      {list.length ? (
        <ul className="divide-y divide-line">
          {list.map((c) => (
            <li key={c._id} className="flex items-baseline justify-between gap-4 py-2">
              <span><Link to={`/companies/${c._id}`} className="font-semibold hover:text-brand hover:underline">{c.name}</Link><span className="block text-sm text-ink-3">{date(c.visitDate)}</span></span>
              <span className="text-right text-sm text-ink-2">{c.selected === null ? 'Result not recorded' : `${number(c.selected)} selected`}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-ink-2">{season.upcoming ? 'Not reached yet.' : season.figures?.companiesVisited === null ? 'Data unavailable.' : 'No company in this period.'}</p>}
      {season.companies.length > FIRST && <button type="button" className="mt-3 text-sm font-semibold text-brand hover:underline" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${season.companies.length}`}</button>}
    </Panel>
  );
}

/** What colleges do publish: totals for whole years. */
function WholeYears() {
  const { data } = useApi('/official-reports');
  const grouping = useApi('/insights/grouping');
  if (!data?.items.length || !grouping.data) return null;
  const reports = data.items;
  const nirf = reports[0].kind === 'nirf';
  const rows = reports.map((r) => {
    const groups = officialGroups(r, grouping.data.circuital);
    const main = nirf ? mainProgramme(r.programmes) : null;
    return { year: r.placementYear, companies: r.highlights?.companiesOfferingJobs ?? null, placed: main ? main.placed : r.totals.placed, percentage: main ? main.percentage : r.totals.percentage, groups };
  });
  const group = (g) => (g ? <>{number(g.placed)}<span className="block text-sm text-ink-3">{percent(g.percentage)} of {number(g.participated)}</span></> : UNAVAILABLE);
  return (
    <section className="space-y-3" aria-labelledby="years-title">
      <div>
        <h2 id="years-title" className="text-lg font-bold">Whole years, officially published</h2>
        <p className="max-w-3xl text-ink-2">{nirf ? 'From the forms your college filed for NIRF, which have no company or branch figures.' : 'From your college’s yearly reports, which do not give months. Circuital and non-circuital are B.Tech students, added up from each report’s department table.'}</p>
      </div>
      <DataTable
        caption="Official yearly totals" rows={rows} rowKey={(r) => r.year}
        columns={[
          { key: 'y', header: 'Year', cell: (r) => <Link className="font-semibold text-brand hover:underline" to={`/results?year=${r.year}`}>{r.year}</Link> },
          { key: 'c', header: 'Companies that made offers', align: 'right', cell: (r) => show(r.companies) },
          { key: 'p', header: 'Students placed', align: 'right', cell: (r) => <>{number(r.placed)}<span className="block text-sm text-ink-3">{percent(r.percentage)}</span></> },
          { key: 'a', header: 'Circuital, B.Tech', align: 'right', cell: (r) => group(r.groups?.circuital) },
          { key: 'n', header: 'Non-circuital, B.Tech', align: 'right', cell: (r) => group(r.groups?.nonCircuital) },
        ]}
      />
    </section>
  );
}
