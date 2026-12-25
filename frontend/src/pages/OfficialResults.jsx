import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { ChartCard, Columns, PlainTable, RankedBars, SeasonComparison } from '../components/analytics/Charts.jsx';
import { FilterSelect } from '../components/common/Field.jsx';
import { PageHeader, Panel, StatGroup } from '../components/common/Page.jsx';
import { NirfReport, NirfTrend } from '../components/official/NirfReports.jsx';
import { EmptyState, Loadable, Skeleton } from '../components/common/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { date, lpa, number, percent } from '../utils/format.js';

const TRENDS = [
  { key: 'percentage', label: 'Placement percentage', format: percent },
  { key: 'placed', label: 'Students placed' },
  { key: 'averageCtc', label: 'Average CTC, LPA' },
  { key: 'medianCtc', label: 'Median CTC, LPA' },
];
const sameCourse = (a, b) => a.toLowerCase().replaceAll('&', 'and') === b?.toLowerCase().replaceAll('&', 'and');
const rate = (v) => `${v}%`;

export default function OfficialResults() {
  const query = useApi('/official-reports');
  return (
    <>
      <PageHeader title="Official Results" description="Yearly placement figures as your college published them." />
      <Loadable query={query} skeleton={<div className="space-y-5"><Skeleton className="h-52" /><Skeleton className="h-72" /></div>}>
        {({ items }) => (items.length ? <Reports reports={items} /> : (
          <div className="panel"><EmptyState title="No official reports for your college yet">We could not find published placement figures for your college. Your placement cell can ask the site’s administrator to add them.</EmptyState></div>
        ))}
      </Loadable>
    </>
  );
}

function Reports({ reports }) {
  const [year, setYear] = useState(reports[0].placementYear);
  const report = reports.find((r) => r.placementYear === year);
  const isNirf = report.kind === 'nirf';
  const seasons = [...reports].reverse().map((r) => ({ season: r.placementYear, ...r.totals, averageCtc: r.highlights.averageCtc, medianCtc: r.highlights.medianCtc }));
  return (
    <div className="space-y-5">
      {isNirf ? <NirfTrend reports={reports} year={year} /> : <ChartCard title="Year by year" description="Percentage of students who actively took part" table={{ headers: ['Season', ...TRENDS.map((t) => t.label)], rows: seasons.map((s) => [s.season, ...TRENDS.map((t) => (t.format ?? number)(s[t.key]))]) }}>
        <SeasonComparison seasons={seasons.map((s) => ({ ...s, season: s.season.slice(2) }))} metrics={TRENDS.map((t) => (t.format ? { ...t, format: (v) => `${Math.round(v)}%` } : t))} current={year.slice(2)} />
      </ChartCard>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{isNirf ? `Graduates of ${year}` : year}</h2>
        <FilterSelect label="Report year" value={year} onChange={setYear} options={reports.map((r) => r.placementYear)} />
      </div>
      {isNirf ? <NirfReport report={report} /> : <Report key={year} report={report} />}
      <Source report={report} />
    </div>
  );
}

function Report({ report }) {
  const { user } = useAuth();
  const { highlights: h, totals, programmes, courses, sectors, notes } = report;
  const [programme, setProgramme] = useState(programmes[0].name);
  const own = programme === 'B.Tech' ? courses.find((c) => c.programme === programme && sameCourse(c.name, user.department)) : null;
  const shown = courses.filter((c) => c.programme === programme).sort((a, b) => b.percentage - a.percentage || b.placed - a.placed);
  const bands = [
    ['20+ LPA', h.offersAbove20], ['10–20 LPA', h.offers10to20], ['6–10 LPA', h.offers6to10], ['Not disclosed', h.offersUndisclosed],
  ].map(([band, offers]) => ({ band, offers }));
  return (
    <div className="space-y-5">
      <StatGroup columns="sm:grid-cols-3 xl:grid-cols-4" items={[
        { label: 'Placement percentage', value: percent(totals.percentage), hint: `${number(totals.placed)} of ${number(totals.participated)} who took part` },
        { label: 'Students registered', value: number(h.registered), hint: 'For placement' },
        { label: 'Average CTC', value: lpa(h.averageCtc) },
        { label: 'Median CTC', value: lpa(h.medianCtc) },
        { label: 'Companies that made offers', value: number(h.companiesOfferingJobs), hint: 'Full-time offers' },
        { label: 'Job offers', value: number(h.jobOffers), hint: 'Including pre-placement offers' },
        { label: 'Pre-placement offers', value: number(h.ppoReceived), hint: `${number(h.ppoAccepted)} accepted` },
        { label: 'International offers', value: number(h.internationalOffers), hint: `${number(h.psuOffers)} from public sector companies` },
      ]} />
      {notes.map((note) => <p key={note} className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">{note}</p>)}
      <Panel title="Programmes" description="CTC in LPA">
        <PlainTable
          caption={`Programmes in ${report.placementYear}`} headers={['Programme', 'Placed', 'Took part', 'Percentage', 'Average CTC', 'Median CTC']}
          rows={programmes.map((p) => [p.name, number(p.placed), number(p.participated), percent(p.percentage), number(p.averageCtc, '–'), number(p.medianCtc, '–')])}
        />
      </Panel>
      <Panel
        title="Departments" description={own ? `${own.name}: ${number(own.placed)} of ${number(own.participated)} students placed (${percent(own.percentage)})` : 'Students placed out of those who took part'}
        actions={<FilterSelect label="Programme" value={programme} onChange={setProgramme} options={programmes.map((p) => p.name)} />}
      >
        <ul className="divide-y divide-line">
          {shown.map((c) => (
            <li key={c.name} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-3 py-2.5 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_9.5rem] ${c === own ? 'rounded-lg bg-brand-soft' : ''}`}>
              <span className={c === own ? 'font-semibold' : ''}>{c.name}{c === own && <span className="ml-2 text-sm font-medium text-brand">Your department</span>}</span>
              <span aria-hidden className="order-last col-span-2 h-2.5 overflow-hidden rounded-sm bg-line sm:order-none sm:col-span-1"><span className="block h-full rounded-r-sm bg-brand" style={{ width: `${c.percentage}%` }} /></span>
              <span className="text-right whitespace-nowrap tabular-nums"><strong>{percent(c.percentage)}</strong> <span className="text-sm text-ink-2">{c.placed} of {c.participated}</span></span>
            </li>
          ))}
        </ul>
      </Panel>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <ChartCard title="Students placed by sector" table={{ headers: ['Sector', 'Students', 'Share'], rows: sectors.map((s) => [s.name, s.placed, rate(Math.round((s.placed / totals.placed) * 100))]) }}>
          <RankedBars data={sectors} nameKey="name" valueKey="placed" unit="students" />
        </ChartCard>
        <ChartCard title="Offers by package" table={{ headers: ['Package', 'Offers'], rows: bands.map((b) => [b.band, b.offers]) }}>
          <Columns data={bands} nameKey="band" valueKey="offers" unit="offers" height={280} />
        </ChartCard>
      </div>
    </div>
  );
}

function Source({ report }) {
  return (
    <p className="text-sm text-ink-2">
      {report.kind === 'nirf'
        ? <>Source: the form your college filed for the government’s NIRF ranking and published on its own website, read on {date(report.retrievedOn)}. It has no company or department figures.</>
        : <>Source: {report.publisher}, read on {date(report.retrievedOn)}.</>}{' '}
      These are the college’s own totals, separate from the figures PlacementIQ works out on other pages.{' '}
      <a href={report.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">Open the report<ExternalLink className="size-3.5" aria-hidden /></a>
    </p>
  );
}
