import { Link } from 'react-router-dom';
import { useApi } from '../../hooks/useApi.js';
import { lpa, number, percent } from '../../utils/format.js';
import { StatGroup } from '../common/Page.jsx';

/** The latest published report, so there is something real to see before this season has data. */
export function OfficialSummary() {
  const { data } = useApi('/official-reports');
  const report = data?.items[0];
  if (!report) return null;
  const { highlights: h, totals } = report;
  return (
    <div>
      <StatGroup title={`Official results for ${report.placementYear}`} columns="sm:grid-cols-4" items={[
        { label: 'Placement percentage', value: percent(totals.percentage), hint: 'Of students who took part' },
        { label: 'Students placed', value: number(totals.placed), hint: `Of ${number(totals.participated)} who took part` },
        { label: 'Average CTC', value: lpa(h.averageCtc), hint: `Median ${lpa(h.medianCtc)}` },
        { label: 'Companies that made offers', value: number(h.companiesOfferingJobs), hint: 'Full-time offers' },
      ]} />
      <p className="mt-2 text-sm text-ink-2">Published by the college. <Link to="/official-results" className="font-semibold text-brand hover:underline">See departments and earlier years</Link></p>
    </div>
  );
}
