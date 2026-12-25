import { useState } from 'react';
import { Link } from 'react-router-dom';
import { date, lpa, number, percent } from '../../utils/format.js';
import { mainProgramme } from '../../utils/official.js';
import { Change } from '../analytics/Change.jsx';
import { FilterSelect } from '../common/Field.jsx';
import { Panel } from '../common/Page.jsx';

const totalsOf = (r) => {
  if (r.kind === 'nirf') {
    const p = mainProgramme(r.programmes);
    return { percentage: p.percentage, placed: p.placed, medianCtc: p.medianCtc };
  }
  return { percentage: r.totals.percentage, placed: r.totals.placed, participated: r.totals.participated, averageCtc: r.highlights.averageCtc, medianCtc: r.highlights.medianCtc, companies: r.highlights.companiesOfferingJobs };
};
const ROWS = [['percentage', 'Placement percentage', percent, true], ['placed', 'Students placed', number], ['participated', 'Students who took part', number], ['averageCtc', 'Average package', lpa], ['medianCtc', 'Median package', lpa], ['companies', 'Companies that made offers', number]];
const key = (name) => name.toLowerCase().replaceAll('&', 'and');

function Rows({ caption, first, years, rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <caption className="sr-only">{caption}</caption>
        <thead><tr className="border-b border-line text-sm text-ink-2"><th scope="col" className="py-2 pr-3 font-semibold">{first}</th>{[...years, 'Change'].map((y) => <th key={y} scope="col" className="px-3 py-2 text-right font-semibold whitespace-nowrap">{y}</th>)}</tr></thead>
        <tbody>
          {rows.map(({ label, values, format, points }) => (
            <tr key={label} className="border-b border-line last:border-0">
              <th scope="row" className="min-w-40 py-2.5 pr-3 font-medium">{label}</th>
              {values.map((v, i) => <td key={i} className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{format(v, 'Data unavailable')}</td>)}
              <td className="px-3 py-2.5 text-right"><Change from={values[0] ?? null} to={values[1] ?? null} points={points} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The college's own yearly reports for the two seasons. Kept apart, because they count differently. */
export function OfficialComparison({ reports, years }) {
  const pair = years.map((y) => reports.find((r) => r.placementYear === y));
  const [programme, setProgramme] = useState('');
  if (years[0] === years[1] || !pair.some(Boolean)) return null;
  if (!pair.every(Boolean) || pair[0].kind !== pair[1].kind) {
    const known = pair.find(Boolean);
    return <Panel title="Officially published results"><p className="text-ink-2">Only {known.placementYear} has a comparable official report. <Link className="font-semibold text-brand hover:underline" to="/official-results">See official results</Link></p></Panel>;
  }
  const totals = pair.map(totalsOf);
  const nirf = pair[0].kind === 'nirf';
  const programmes = nirf ? [] : [...new Set(pair.flatMap((r) => r.courses.map((c) => c.programme)))];
  const shown = programme || programmes[0];
  const courses = nirf ? [] : pair.map((r) => r.courses.filter((c) => c.programme === shown));
  const names = nirf ? [] : [...new Map(courses.flat().map((c) => [key(c.name), c.name]))].sort((x, y) => x[1].localeCompare(y[1]));
  return (
    <Panel title="Officially published results" description={nirf ? `${mainProgramme(pair[1].programmes).name}, from the forms your college filed for NIRF. Yearly totals only.` : 'From your college’s yearly placement reports. Yearly totals only, counted by the college’s own rules, so they are kept apart from the figures above.'}>
      <Rows caption="Official results compared" first="Measure" years={years} rows={ROWS.filter(([k]) => totals.some((t) => t[k] !== undefined)).map(([k, label, format, points]) => ({ label, format, points, values: totals.map((t) => t[k] ?? null) }))} />
      {names.length > 0 && (
        <div className="mt-6">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold">Placement percentage by department</h3><FilterSelect label="Programme" options={programmes} value={shown} onChange={setProgramme} /></div>
          <Rows caption="Official department results compared" first="Department" years={years} rows={names.map(([k, label]) => ({ label, format: percent, points: true, values: courses.map((list) => list.find((c) => key(c.name) === k)?.percentage ?? null) }))} />
        </div>
      )}
      <p className="mt-4 text-sm text-ink-3">Read from the published reports on {date(pair[1].retrievedOn)}. <Link className="font-semibold text-brand hover:underline" to="/official-results">Open the reports and their sources</Link></p>
    </Panel>
  );
}
