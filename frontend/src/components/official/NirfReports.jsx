import { useState } from 'react';
import { lpa, number, percent } from '../../utils/format.js';
import { mainProgramme } from '../../utils/official.js';
import { ChartCard, PlainTable, SeasonComparison } from '../analytics/Charts.jsx';
import { FilterSelect } from '../common/Field.jsx';
import { Panel, StatGroup } from '../common/Page.jsx';

const TRENDS = [
  { key: 'percentage', label: 'Graduates placed, %', format: percent },
  { key: 'placed', label: 'Students placed' },
  { key: 'medianCtc', label: 'Median salary, LPA' },
  { key: 'higherStudies', label: 'Went on to higher studies' },
];

/** Year by year for one programme, since salaries and rates cannot be added across programmes. */
export function NirfTrend({ reports, year }) {
  const names = [...new Set(reports.flatMap((r) => r.programmes.map((p) => p.name)))];
  const [programme, setProgramme] = useState(mainProgramme(reports[0].programmes).name);
  const seasons = [...reports].reverse().flatMap((r) => {
    const found = r.programmes.find((p) => p.name === programme);
    return found ? [{ ...found, season: r.placementYear }] : [];
  });
  return (
    <div className="space-y-3">
      {names.length > 1 && <FilterSelect label="Programme" value={programme} onChange={setProgramme} options={names} />}
      <ChartCard title="Year by year" description={programme} table={{ headers: ['Graduated in', ...TRENDS.map((t) => t.label)], rows: seasons.map((s) => [s.season, ...TRENDS.map((t) => (t.format ?? number)(s[t.key]))]) }}>
        <SeasonComparison seasons={seasons.map((s) => ({ ...s, season: s.season.slice(2) }))} metrics={TRENDS.map((t) => (t.format ? { ...t, format: (v) => `${Math.round(v)}%` } : t))} current={year.slice(2)} />
      </ChartCard>
    </div>
  );
}

export function NirfReport({ report }) {
  const { programmes, scope, notes } = report;
  const main = mainProgramme(programmes);
  return (
    <>
      <StatGroup title={main.name} columns="sm:grid-cols-4" items={[
        { label: 'Graduates placed', value: percent(main.percentage), hint: `${number(main.placed)} of ${number(main.graduated)} graduates` },
        { label: 'Median salary', value: main.placed ? lpa(main.medianCtc) : 'None placed', hint: 'Of placed graduates' },
        { label: 'Higher studies', value: number(main.higherStudies), hint: 'Chose further study instead' },
        { label: 'Neither reported', value: number(main.graduated - main.placed - main.higherStudies), hint: 'Not placed or studying further' },
      ]} />
      {notes.map((note) => <p key={note} className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">{note}</p>)}
      <Panel title="What graduates did" description={`${scope}. Students who finished on time.`}>
        <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2" aria-hidden>
          <Key colour="bg-brand">Placed</Key><Key colour="bg-teal-600">Higher studies</Key><Key colour="bg-line">Neither reported</Key>
        </ul>
        <ul className="space-y-4">
          {programmes.map((p) => (
            <li key={p.name}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="font-semibold">{p.name}</span>
                <span className="text-sm text-ink-2 tabular-nums">{number(p.placed)} placed, {number(p.higherStudies)} in higher studies, of {number(p.graduated)}</span>
              </div>
              <div aria-hidden className="mt-1.5 flex h-3 gap-0.5 overflow-hidden rounded-sm bg-line">
                {p.placed > 0 && <span className="bg-brand" style={{ width: `${(p.placed / p.graduated) * 100}%` }} />}
                {p.higherStudies > 0 && <span className="bg-teal-600" style={{ width: `${(p.higherStudies / p.graduated) * 100}%` }} />}
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Programmes" description="Salary in LPA">
        <PlainTable
          caption={`Programmes in ${report.placementYear}`} headers={['Programme', 'Graduated', 'Placed', 'Percentage', 'Higher studies', 'Median salary']}
          rows={programmes.map((p) => [p.name, number(p.graduated), number(p.placed), percent(p.percentage), number(p.higherStudies), number(p.medianCtc, '–')])}
        />
      </Panel>
    </>
  );
}

const Key = ({ colour, children }) => <li className="flex items-center gap-2"><span className={`size-3 rounded-sm ${colour}`} />{children}</li>;
