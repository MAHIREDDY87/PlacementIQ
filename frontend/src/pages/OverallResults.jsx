import { useEffect, useRef } from 'react';
import { ExportButton, PageHeader, Panel, StatGroup } from '../components/common/Page.jsx';
import { EmptyState, Loadable, Skeleton } from '../components/common/States.jsx';
import { OfficialComparison } from '../components/insights/OfficialComparison.jsx';
import { NirfReport } from '../components/official/NirfReports.jsx';
import { PublishedReport, ReportSource } from '../components/official/PublishedReport.jsx';
import { ResultTabs } from '../components/placement/ResultTabs.jsx';
import { PlainTable } from '../components/analytics/Charts.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { useFilters } from '../hooks/useFilters.js';
import { lpa, number, percent, plural } from '../utils/format.js';

function Coverage({ data }) {
  const { placementPercentage: value, eligibleStudents, uniqueStudentsPlaced, studentsNotPlaced, placementNote } = data;
  if (value === null) {
    return (
      <Panel title="Overall placement percentage">
        <p className="text-2xl font-bold text-ink-3">Not available</p>
        <p className="mt-1 text-ink-2">{placementNote}. The percentage is shown once the placement cell records them.</p>
        <p className="mt-3 font-medium">{plural(uniqueStudentsPlaced, 'student')} placed so far.</p>
      </Panel>
    );
  }
  return (
    <Panel title="Overall placement percentage">
      <p className="text-5xl font-extrabold tracking-tight">{percent(value)}</p>
      <div role="img" aria-label={`${percent(value)} of eligible students placed`} className="mt-5 h-3 overflow-hidden rounded-md bg-line"><div className="h-full rounded-r-md bg-brand" style={{ width: `${value}%` }} /></div>
      <dl className="mt-4 grid grid-cols-3 gap-4">
        {[['Placed', uniqueStudentsPlaced], ['Not yet placed', studentsNotPlaced], ['Eligible', eligibleStudents]].map(([label, n]) => (
          <div key={label}><dt className="text-sm text-ink-2">{label}</dt><dd className="text-xl font-bold">{number(n)}</dd></div>
        ))}
      </dl>
    </Panel>
  );
}

/** What this site has on record for a season: verified offers and published company results. */
function Recorded({ year }) {
  const query = useApi('/analytics/overall-placement', { placementYear: year });
  return (
    <Loadable query={query} skeleton={<div className="space-y-5"><Skeleton className="h-56" /><Skeleton className="h-40" /></div>}>
      {(data) => (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <Coverage data={data} />
            <Panel title="Packages" description="In LPA, from verified offers">
              <PlainTable
                caption="Salary statistics" headers={['', 'Every offer', 'Best offer per student']}
                rows={[
                  ['Highest', lpa(data.salary.offerLevel.highest), lpa(data.salary.studentLevel.highest)],
                  ['Average', lpa(data.salary.offerLevel.average), lpa(data.salary.studentLevel.average)],
                  ['Median', lpa(data.salary.offerLevel.median), lpa(data.salary.studentLevel.median)],
                  ['Based on', plural(data.salary.offerLevel.count, 'offer'), plural(data.salary.studentLevel.count, 'student')],
                ]}
              />
              <p className="mt-3 text-sm text-ink-3">Average and median elsewhere in PlacementIQ use every offer.{data.highestPackage > (data.salary.offerLevel.highest ?? 0) && ` The highest package in published company results is ${lpa(data.highestPackage)}.`}</p>
            </Panel>
          </div>
          <StatGroup title="Offers" columns="sm:grid-cols-3" items={[
            { label: 'Total offers', value: number(data.totalOffers), hint: 'Verified, not withdrawn' },
            { label: 'Accepted', value: number(data.acceptedOffers) },
            { label: 'Students joined', value: number(data.studentsJoined), hint: 'Started work at the company' },
            { label: 'Declined', value: number(data.declinedOffers) },
            { label: 'Withdrawn', value: number(data.withdrawnOffers), hint: 'Not counted in any total' },
            { label: 'Multiple offers', value: number(data.studentsWithMultipleOffers), hint: 'Students with two or more' },
          ]} />
          <StatGroup title="Companies" columns="sm:grid-cols-5" items={[
            { label: 'Coming', value: number(data.companiesUpcoming), hint: 'Not visited yet' },
            { label: 'Visited', value: number(data.companiesVisited), hint: 'Unique companies' },
            { label: 'Hiring now', value: number(data.companiesHiring) },
            { label: 'Results pending', value: number(data.companiesPending) },
            { label: 'Completed hiring', value: number(data.companiesCompleted) },
          ]} />
          <Panel title="Totals reported by companies" description="A student who took part with several companies is counted once for each, so these are not numbers of unique students.">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[['Companies reporting', data.companyReported.companies], ['Registrations', data.companyReported.registered], ['Participations', data.companyReported.participated], ['Selections', data.companyReported.selected]].map(([label, n]) => (
                <div key={label}><dt className="text-sm text-ink-2">{label}</dt><dd className="text-xl font-bold">{number(n)}</dd></div>
              ))}
            </dl>
          </Panel>
        </div>
      )}
    </Loadable>
  );
}

/** Years with an official report or a season here, newest first. The newest report opens first. */
export default function OverallResults() {
  const { seasons, placementYear, loading } = useSeason();
  const official = useApi('/official-reports');
  const [filters, setFilters] = useFilters({ year: '' });
  // Choosing a season in the top bar opens that year here too.
  const lastSeason = useRef(placementYear);
  useEffect(() => {
    if (lastSeason.current && lastSeason.current !== placementYear) setFilters({ year: placementYear });
    lastSeason.current = placementYear;
  }, [placementYear, setFilters]);
  const reports = official.data?.items ?? [];
  const years = [...new Set([...reports.map((r) => r.placementYear), ...seasons.map((s) => s.name)])].sort().reverse();
  const year = years.includes(filters.year) ? filters.year : reports[0]?.placementYear ?? (placementYear || years[0]);
  const report = reports.find((r) => r.placementYear === year);
  const previous = report && reports.find((r) => r.placementYear < year);
  const season = seasons.find((s) => s.name === year);
  const ready = !loading && (official.data || official.error);
  return (
    <>
      <PageHeader title="Placement Results" description={year ? `The whole college in ${year}.` : undefined}>
        {season && <ExportButton type="overall" params={{ placementYear: year }} />}
      </PageHeader>
      <ResultTabs />
      {official.error && <p role="alert" className="mb-5 rounded-lg bg-bad-soft px-4 py-3 text-bad">The official reports could not be loaded. <button type="button" className="font-semibold underline" onClick={official.reload}>Try again</button></p>}
      {!ready ? <div className="space-y-5" role="status" aria-label="Loading"><Skeleton className="h-16" /><Skeleton className="h-56" /></div>
        : !years.length ? <div className="panel"><EmptyState title="No results yet">Results appear here when your college publishes a report, or when the placement cell adds a season.</EmptyState></div> : (
          <div className="space-y-8">
            <section aria-labelledby="year-title">
              <h2 id="year-title" className="mb-2 font-bold">Year</h2>
              <ul className="flex flex-wrap gap-2">
                {years.map((y) => {
                  const state = reports.some((r) => r.placementYear === y) ? 'Official report' : seasons.find((s) => s.name === y)?.isActive ? 'Current season' : 'Recorded here';
                  return (
                    <li key={y}>
                      <button type="button" aria-pressed={y === year} onClick={() => setFilters({ year: y })} className={`rounded-lg border px-4 py-2 text-left ${y === year ? 'border-brand bg-brand-soft text-brand' : 'border-line-strong bg-surface hover:bg-canvas'}`}>
                        <span className="block font-bold">{y}</span><span className={`block text-sm ${y === year ? '' : 'text-ink-3'}`}>{state}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
            <section className="space-y-5" aria-labelledby="official-title">
              <h2 id="official-title" className="text-xl font-bold">Official results, {year}</h2>
              {report ? (
                <>
                  {report.kind === 'nirf' ? <NirfReport report={report} /> : <PublishedReport key={year} report={report} />}
                  {previous && <OfficialComparison reports={reports} years={[previous.placementYear, year]} title={`Compared with ${previous.placementYear}`} />}
                  <ReportSource report={report} />
                </>
              ) : <div className="panel"><EmptyState title={`No official report for ${year} yet`}>{reports.length ? 'Colleges usually publish a year’s results after the season ends. Choose an earlier year above.' : 'We could not find published placement figures for your college.'}</EmptyState></div>}
            </section>
            {season && <section className="space-y-5" aria-labelledby="recorded-title"><h2 id="recorded-title" className="text-xl font-bold">Recorded by the placement cell, {year}</h2><Recorded key={year} year={year} /></section>}
          </div>
        )}
    </>
  );
}
