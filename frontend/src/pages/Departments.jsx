import { useState } from 'react';
import { ChartCard, Donut, RankedBars } from '../components/analytics/Charts.jsx';
import { DataTable } from '../components/common/DataTable.jsx';
import { FilterSelect } from '../components/common/Field.jsx';
import { ExportButton, PageHeader, Panel } from '../components/common/Page.jsx';
import { DepartmentTabs } from '../components/insights/Tabs.jsx';
import { EmptyState, Loadable, Skeleton } from '../components/common/States.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { isActiveDepartment, lpa, number, percent, shortDepartment } from '../utils/format.js';

const columns = [
  { key: 'department', header: 'Department', className: 'min-w-56 font-semibold', cell: (d) => d.department },
  { key: 'eligible', header: 'Eligible', align: 'right', cell: (d) => number(d.eligibleStudents, 'Not recorded') },
  { key: 'placed', header: 'Placed', align: 'right', cell: (d) => number(d.uniqueStudentsPlaced) },
  { key: 'percent', header: 'Placement', align: 'right', cell: (d) => <strong>{percent(d.placementPercentage, '–')}</strong> },
  { key: 'offers', header: 'Offers', align: 'right', cell: (d) => number(d.totalOffers) },
  { key: 'average', header: 'Average', align: 'right', className: 'whitespace-nowrap', cell: (d) => lpa(d.averagePackage, '–') },
  { key: 'highest', header: 'Highest', align: 'right', className: 'whitespace-nowrap', cell: (d) => lpa(d.highestPackage, '–') },
  { key: 'companies', header: 'Companies open to them', align: 'right', cell: (d) => number(d.companiesEligible) },
];

export default function Departments() {
  const { placementYear, seasonLabel, loading } = useSeason();
  const query = useApi(loading ? null : '/analytics/department-wise', { placementYear });
  return (
    <>
      <PageHeader title="Department Analytics" description={`Placements by department in ${seasonLabel}, from verified offers only.`}>
        <ExportButton type="departments" params={{ placementYear }} />
      </PageHeader>
      <DepartmentTabs />
      <Loadable query={query} skeleton={<div className="space-y-5"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>}>
        {({ items }) => {
          const active = items.filter(isActiveDepartment);
          return active.length ? <DepartmentView items={active} /> : <div className="panel"><EmptyState title="No department data yet">Departments appear here once eligible students or verified offers are recorded.</EmptyState></div>;
        }}
      </Loadable>
    </>
  );
}

function DepartmentView({ items }) {
  const [picked, setPicked] = useState(null);
  const named = items.map((d) => ({ ...d, name: shortDepartment(d.department) }));
  const ranked = named.filter((d) => d.placementPercentage !== null).sort((a, b) => b.placementPercentage - a.placementPercentage);
  const placed = named.filter((d) => d.uniqueStudentsPlaced).sort((a, b) => b.uniqueStudentsPlaced - a.uniqueStudentsPlaced);
  const current = items.find((d) => d.department === picked) ?? items.find((d) => d.totalOffers) ?? items[0];
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard title="Placement percentage" description="Students placed out of eligible students" table={{ headers: ['Department', 'Placement'], rows: ranked.map((d) => [d.name, percent(d.placementPercentage)]) }}>
          <RankedBars data={ranked} nameKey="name" valueKey="placementPercentage" format={(v) => percent(v)} labelWidth={140} />
        </ChartCard>
        <ChartCard title="Students placed" description="Each student counted once" table={{ headers: ['Department', 'Students'], rows: placed.map((d) => [d.name, d.uniqueStudentsPlaced]) }}>
          <RankedBars data={placed} nameKey="name" valueKey="uniqueStudentsPlaced" unit="students" labelWidth={140} />
        </ChartCard>
      </div>
      <DataTable caption="Departments" columns={columns} rows={items} rowKey={(d) => d.department} />
      <Panel title="Roles within a department" description="Verified offers by role" actions={<FilterSelect label="Department" options={items.map((d) => ({ value: d.department, label: shortDepartment(d.department) }))} value={current.department} onChange={setPicked} />}>
        {current.roleDistribution.length ? <Donut data={current.roleDistribution} nameKey="role" valueKey="offers" unit="offers" /> : <EmptyState title="No verified offers yet" />}
      </Panel>
    </div>
  );
}
