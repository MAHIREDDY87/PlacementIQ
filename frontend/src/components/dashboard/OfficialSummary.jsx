import { Link } from 'react-router-dom';
import { useApi } from '../../hooks/useApi.js';
import { lpa, number, percent } from '../../utils/format.js';
import { mainProgramme } from '../../utils/official.js';
import { StatGroup } from '../common/Page.jsx';

/** The latest published report, so there is something real to see before this season has data. */
export function OfficialSummary() {
  const { data } = useApi('/official-reports');
  const report = data?.items[0];
  if (!report) return null;
  const isNirf = report.kind === 'nirf';
  return (
    <div>
      <StatGroup
        title={isNirf ? `Official results for graduates of ${report.placementYear}: ${mainProgramme(report.programmes).name}` : `Official results for ${report.placementYear}`}
        columns="sm:grid-cols-4" items={isNirf ? nirfItems(mainProgramme(report.programmes)) : officeItems(report)}
      />
      <p className="mt-2 text-sm text-ink-2">
        Published by the college. <Link to="/official-results" className="font-semibold text-brand hover:underline">{isNirf ? 'See other programmes and earlier years' : 'See departments and earlier years'}</Link>
      </p>
    </div>
  );
}

const officeItems = ({ highlights: h, totals }) => [
  { label: 'Placement percentage', value: percent(totals.percentage), hint: 'Of students who took part' },
  { label: 'Students placed', value: number(totals.placed), hint: `Of ${number(totals.participated)} who took part` },
  { label: 'Average CTC', value: lpa(h.averageCtc), hint: `Median ${lpa(h.medianCtc)}` },
  { label: 'Companies that made offers', value: number(h.companiesOfferingJobs), hint: 'Full-time offers' },
];

const nirfItems = (p) => [
  { label: 'Graduates placed', value: percent(p.percentage), hint: 'Of all who graduated on time' },
  { label: 'Students placed', value: number(p.placed), hint: `Of ${number(p.graduated)} graduates` },
  { label: 'Median salary', value: p.placed ? lpa(p.medianCtc) : 'None placed', hint: 'Of placed graduates' },
  { label: 'Higher studies', value: number(p.higherStudies), hint: 'Chose further study instead' },
];
