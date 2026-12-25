import { useState } from 'react';
import { ChartCard, SeasonComparison } from '../components/analytics/Charts.jsx';
import { FilterSelect } from '../components/common/Field.jsx';
import { PageHeader } from '../components/common/Page.jsx';
import { NirfReport, NirfTrend } from '../components/official/NirfReports.jsx';
import { PublishedReport, ReportSource } from '../components/official/PublishedReport.jsx';
import { EmptyState, Loadable, Skeleton } from '../components/common/States.jsx';
import { useApi } from '../hooks/useApi.js';
import { number, percent } from '../utils/format.js';

const TRENDS = [
  { key: 'percentage', label: 'Placement percentage', format: percent },
  { key: 'placed', label: 'Students placed' },
  { key: 'averageCtc', label: 'Average CTC, LPA' },
  { key: 'medianCtc', label: 'Median CTC, LPA' },
];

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
      {isNirf ? <NirfReport report={report} /> : <PublishedReport key={year} report={report} />}
      <ReportSource report={report} />
    </div>
  );
}
