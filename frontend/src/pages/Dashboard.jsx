import { Link, useNavigate } from 'react-router-dom';
import { ChartCard, Columns, Donut, RankedBars, SeasonComparison } from '../components/analytics/Charts.jsx';
import { PageHeader, StatGroup } from '../components/common/Page.jsx';
import { EmptyState, Loadable, Skeleton } from '../components/common/States.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { CompanyListPanel } from '../components/dashboard/CompanyListPanel.jsx';
import { OfficialSummary } from '../components/dashboard/OfficialSummary.jsx';
import { PipelineStrip } from '../components/dashboard/PipelineStrip.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { date, lpa, month, number, percent, plural } from '../utils/format.js';
import { SEASON_METRICS } from '../utils/metrics.js';

export default function Dashboard() {
  const { placementYear, seasonLabel, loading } = useSeason();
  const query = useApi(loading ? null : '/analytics/dashboard', { placementYear });
  const years = useApi('/analytics/placement-years');
  const started = query.data?.stats.totalDrives > 0;
  return (
    <>
      <PageHeader title="Dashboard" description={`Placement activity for ${seasonLabel}, from verified records.`} />
      <div className="space-y-5">
        {query.data && !started && <OfficialSummary />}
        <Loadable query={query} skeleton={<div className="space-y-5"><Skeleton className="h-44" /><Skeleton className="h-52" /><Skeleton className="h-80" /></div>}>
          {(data) => (started ? <SeasonView data={data} seasonLabel={seasonLabel} /> : <NothingYet seasonLabel={seasonLabel} />)}
        </Loadable>
        {started && <OfficialSummary />}
        <Loadable query={years}>
          {({ items }) => started && (
            <ChartCard title="Season by season" description="The same definitions are used for every season." table={{ headers: ['Season', ...SEASON_METRICS.map((m) => m.label)], rows: items.map((s) => [s.season, ...SEASON_METRICS.map((m) => (m.format ? m.format(s[m.key]) : number(s[m.key])))]) }}>
              <SeasonComparison seasons={items} metrics={SEASON_METRICS} current={placementYear} />
            </ChartCard>
          )}
        </Loadable>
      </div>
    </>
  );
}

function NothingYet({ seasonLabel }) {
  const { isAdmin } = useAuth();
  return (
    <div className="panel">
      <EmptyState title={seasonLabel === 'all seasons' ? 'No company drives yet' : `No company drives in ${seasonLabel} yet`} action={isAdmin && <Link to="/admin/import" className="font-semibold text-brand hover:underline">Import a company sheet</Link>}>
        {isAdmin ? 'Add a season, then add companies one by one or import a sheet.' : 'Companies coming, drives in progress, offers and results appear here once your placement cell adds them.'}
      </EmptyState>
    </div>
  );
}

function SeasonView({ data, seasonLabel }) {
  const navigate = useNavigate();
  const { stats } = data;
  const months = data.monthlyVisits.map((m) => ({ ...m, label: month(m.month) }));
  return (
    <div className="space-y-5">
      <PipelineStrip distribution={data.statusDistribution} total={stats.totalDrives} seasonLabel={seasonLabel} />
      <div className="grid gap-5 xl:grid-cols-2">
        <StatGroup
          title="Companies and roles" columns="sm:grid-cols-3"
          items={[
            { label: 'Companies visited', value: number(stats.companiesVisited), hint: 'Unique companies' },
            { label: 'Companies coming', value: number(stats.companiesUpcoming), hint: 'Not visited yet' },
            { label: 'Hiring now', value: number(stats.companiesHiring), hint: 'Registration open or in progress' },
            { label: 'Completed', value: number(stats.companiesCompleted), hint: 'Results published' },
            { label: 'Job roles offered', value: number(stats.rolesOffered), hint: `Of ${stats.rolesInCatalogue} standardized roles` },
            { label: 'Company-role links', value: number(stats.associations), hint: 'Every opening counted' },
          ]}
        />
        <StatGroup
          title="Students and offers" columns="sm:grid-cols-3"
          items={[
            { label: 'Placement percentage', value: percent(stats.placementPercentage), unavailable: stats.placementPercentage === null, hint: stats.placementNote ?? `Of ${number(stats.eligibleStudents)} eligible students` },
            { label: 'Students placed', value: number(stats.uniqueStudentsPlaced), hint: 'Each student counted once' },
            { label: 'Offers received', value: number(stats.totalOffers), hint: `${plural(stats.studentsWithMultipleOffers, 'student')} with more than one` },
            { label: 'Students joined', value: number(stats.studentsJoined), hint: 'Started work at the company' },
            { label: 'Average package', value: lpa(stats.averagePackage), unavailable: stats.averagePackage === null, hint: 'Per verified offer' },
            { label: 'Highest package', value: lpa(stats.highestPackage), unavailable: stats.highestPackage === null, hint: 'Verified offers and results' },
          ]}
        />
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <ChartCard
          title="Companies offering each role" description="Unique companies. Select a bar to see them."
          table={{ headers: ['Role', 'Companies', 'Openings'], rows: data.roleDistribution.map((r) => [r.role, r.uniqueCompanies, r.totalAssociations]) }}
        >
          <RankedBars data={data.roleDistribution.slice(0, 12)} nameKey="role" valueKey="uniqueCompanies" unit="companies" onSelect={(r) => navigate(`/role-analytics?role=${r.roleId}`)} />
          {data.roleDistribution.length > 12 && <p className="mt-2 text-sm text-ink-3">Showing the 12 most offered of {data.roleDistribution.length} roles.</p>}
        </ChartCard>
        <div className="grid min-w-0 gap-5">
          <ChartCard title="Offers by role" description="Verified offers" table={{ headers: ['Role', 'Offers', 'Students'], rows: data.placementsByRole.map((r) => [r.role, r.offers, r.students]) }}>
            <Donut data={data.placementsByRole} nameKey="role" valueKey="offers" unit="offers" />
          </ChartCard>
          <ChartCard title="Company visits by month" table={{ headers: ['Month', 'Companies'], rows: months.map((m) => [m.label, m.companies]) }}>
            <Columns data={months} nameKey="label" valueKey="companies" unit="companies" height={180} labels={months.length <= 14} />
          </ChartCard>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-4">
        <CompanyListPanel title="Recently visited" emptyText="No visits recorded yet" more={{ to: '/companies', label: 'All companies' }} items={data.recentlyVisited.map((c) => ({ id: c._id, name: c.name, logo: c.logo, detail: date(c.visitDate), value: <StatusBadge status={c.recruitmentStatus} /> }))} />
        <CompanyListPanel title="Recently completed" emptyText="No completed drives yet" more={{ to: '/recruitment?status=Completed', label: 'Tracker' }} items={data.recentlyCompleted.map((c) => ({ id: c._id, name: c.name, logo: c.logo, detail: `Completed ${date(c.completedAt)}`, value: `${number(c.selected)} selected` }))} />
        <CompanyListPanel title="Latest verified results" emptyText="No published results yet" more={{ to: '/results/companies', label: 'All results' }} items={data.latestResults.map((c) => ({ id: c.companyId, name: c.name, logo: c.logo, detail: `Published ${date(c.publishedAt)}`, value: lpa(c.highestPackage, '') }))} />
        <CompanyListPanel title="Top hiring companies" emptyText="No published results yet" items={data.topHiring.slice(0, 5).map((c) => ({ id: c.companyId, name: c.name, detail: 'Company-reported', value: `${number(c.selected)} selected` }))} />
      </div>
    </div>
  );
}
