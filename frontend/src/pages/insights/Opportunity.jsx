import { ChartCard, RankedBars, SeasonComparison } from '../../components/analytics/Charts.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { Panel, StatGroup } from '../../components/common/Page.jsx';
import { EmptyState } from '../../components/common/States.jsx';
import { InsightPage } from '../../components/insights/InsightPage.jsx';
import { Provenance } from '../../components/insights/Provenance.jsx';
import { DepartmentTabs } from '../../components/insights/Tabs.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { number, percent, plural, shortDepartment } from '../../utils/format.js';
import { CATEGORY, UNAVAILABLE } from '../../utils/insights.js';

const card = (label, score) => ({ label, value: score ? `${number(score.index)} of 100` : UNAVAILABLE, unavailable: !score, hint: score ? `${plural(score.departments, 'department')}, ${plural(score.eligibleStudents, 'eligible student')}` : 'Needs openings, eligible students and selections' });

export default function Opportunity() {
  return (
    <InsightPage title="Department Analytics" tabs={<DepartmentTabs />} url="/insights/opportunity" description={(s) => `How much opportunity ${s} brought each department, from openings, eligible students and selections.`}>
      {(data) => <View data={data} />}
    </InsightPage>
  );
}

function View({ data }) {
  const { user } = useAuth();
  const ranked = data.departments.filter((d) => d.index !== null).sort((a, b) => b.index - a.index);
  const own = data.departments.find((d) => d.department === user.department);
  const seasons = data.seasons.map((s) => ({ season: s.placementYear, index: s.overall?.index ?? null, openings: s.totalOpenings, companies: s.companiesVisited }));
  const metrics = [{ key: 'index', label: 'Opportunity index' }, { key: 'openings', label: 'Openings' }, { key: 'companies', label: 'Companies visited' }];
  return (
    <div className="space-y-5">
      <StatGroup columns="sm:grid-cols-2 xl:grid-cols-4" items={[card('Whole college', data.overall), card('Circuital', data.circuital), card('Non-circuital', data.nonCircuital), { ...card('Your department', own?.index != null ? { index: own.index, departments: 1, eligibleStudents: own.eligibleStudents } : null), ...(own?.index != null ? { hint: shortDepartment(own.department) } : {}) }].filter((c) => c.label !== 'Your department' || user.department)} />
      <Panel title="How the index is worked out">
        <p className="max-w-3xl text-ink-2">For each department it is the average of two percentages: how many of the season’s {data.totalOpenings === null ? '' : `${number(data.totalOpenings)} `}openings its students could apply for, and how many of its eligible students were selected. Larger departments weigh more in the college’s figure. Companies that visit without openings or selections do not raise it. It describes the records of this college only and is not a ranking of colleges.</p>
      </Panel>
      <ChartCard title="Index by department" table={{ headers: ['Department', 'Index'], rows: ranked.map((d) => [shortDepartment(d.department), number(d.index)]) }}>
        <RankedBars data={ranked.map((d) => ({ ...d, name: shortDepartment(d.department) }))} nameKey="name" valueKey="index" unit="of 100" />
      </ChartCard>
      <DataTable
        caption="Departments" rows={[...ranked, ...data.departments.filter((d) => d.index === null)]} rowKey={(d) => d.department} empty={<EmptyState title="No department data yet">Eligible student counts are set on the season by your placement cell.</EmptyState>}
        columns={[
          { key: 'd', header: 'Department', className: 'min-w-52', cell: (d) => <><strong>{shortDepartment(d.department)}</strong><span className="block text-sm text-ink-3">{CATEGORY[d.group] ?? ''}</span></> },
          { key: 'o', header: 'Openings for them', align: 'right', cell: (d) => <>{number(d.openings, '–')}<span className="block text-sm text-ink-3">{percent(d.access, '')}</span></> },
          { key: 'e', header: 'Eligible', align: 'right', cell: (d) => number(d.eligibleStudents, 'Not recorded') },
          { key: 'r', header: 'Openings per 100 students', align: 'right', cell: (d) => number(d.openingsPer100, '–') },
          { key: 's', header: 'Selected', align: 'right', cell: (d) => <>{number(d.selections, '–')}<span className="block text-sm text-ink-3">{percent(d.outcome, '')}</span></> },
          { key: 'i', header: 'Index', align: 'right', cell: (d) => <strong>{number(d.index, UNAVAILABLE)}</strong> },
        ]}
      />
      {seasons.length > 1 && (
        <ChartCard title="Over the seasons" description="More companies does not always mean more opportunity, so they are shown separately." table={{ headers: ['Season', ...metrics.map((m) => m.label)], rows: seasons.map((s) => [s.season, ...metrics.map((m) => number(s[m.key], UNAVAILABLE))]) }}>
          <SeasonComparison seasons={seasons} metrics={metrics} current={data.placementYear} />
        </ChartCard>
      )}
      <Provenance data={data.provenance} filters={{ placementYear: data.placementYear }} />
    </div>
  );
}
