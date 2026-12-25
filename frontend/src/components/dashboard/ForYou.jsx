import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { date, dateTime, lpa, number, plural, shortDepartment } from '../../utils/format.js';
import { recordsLink } from '../../utils/insights.js';
import { departmentOptions } from '../companies/options.js';
import { FilterSelect } from '../common/Field.jsx';
import { FilterBar, Panel, StatGroup } from '../common/Page.jsx';
import { EmptyState, Loadable, Skeleton } from '../common/States.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { CompanyListPanel } from './CompanyListPanel.jsx';
import { OfficialSummary } from './OfficialSummary.jsx';

const more = (to, label) => ({ to, label });
const jobs = (list, detail) => list.map((o) => ({ id: o._id, to: `/openings/${o._id}`, name: o.title, logo: o.logo, detail: `${o.company}, ${detail(o)}`, value: <StatusBadge status={o.stage ?? o.fit} /> }));

/** A student's own start page: jobs for their department, what is next, and their applications. */
export function ForYou({ department, onDepartment }) {
  const { user } = useAuth();
  const { placementYear, seasonLabel, meta, loading } = useSeason();
  const query = useApi(loading ? null : '/openings/for-you', { placementYear, department });
  const others = departmentOptions(meta).filter((d) => d.value !== user.department);
  return (
    <div className="space-y-5">
      <FilterBar>
        <FilterSelect
          label="Department" value={department} onChange={onDepartment} all={user.department ? `${shortDepartment(user.department)} (yours)` : 'Any department'}
          options={[{ value: 'all', label: 'All departments' }, ...others]}
        />
        {department && <span className="text-sm text-ink-2">Eligibility and applications below are still your own.</span>}
      </FilterBar>
      <Loadable query={query} skeleton={<div className="space-y-5"><Skeleton className="h-40" /><Skeleton className="h-72" /></div>}>
        {(data) => <View data={data} seasonLabel={seasonLabel} placementYear={placementYear} />}
      </Loadable>
      <OfficialSummary />
    </div>
  );
}

function View({ data, seasonLabel, placementYear }) {
  const { applications: a, eligibility: e } = data;
  const where = data.department ? `for ${shortDepartment(data.department)}` : 'for any department';
  const list = `/openings${data.department ? `?department=${encodeURIComponent(data.department)}` : ''}`;
  if (!data.openings && !a.total) {
    return <div className="panel"><EmptyState title={`No openings ${where} in ${seasonLabel} yet`} action={<Link to="/dashboard?view=campus" className="font-semibold text-brand hover:underline">See the whole campus</Link>}>Jobs you can apply for, assessments and deadlines appear here once your placement cell adds them.</EmptyState></div>;
  }
  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-2">
        <StatGroup title={`Openings ${where}`} columns="sm:grid-cols-3" items={[
          { label: 'Companies', value: number(data.companies), hint: 'Coming, hiring or finished' },
          { label: 'Openings', value: number(data.openings), to: list },
          { label: 'Taking applications', value: number(data.openNowTotal), to: `${list}${list.includes('?') ? '&' : '?'}show=open` },
          { label: 'You are eligible', value: number(e.Eligible), to: '/openings?show=eligible', help: 'Your department, CGPA, marks and backlogs from your Career Card, checked against each cutoff.' },
          { label: 'Details needed', value: number(e['Details needed']), to: e['Details needed'] ? '/career-card' : undefined, hint: e['Details needed'] ? 'Complete your Career Card' : undefined },
          { label: 'Not eligible', value: number(e['Not eligible']) },
        ]} />
        <StatGroup title="Your applications" columns="sm:grid-cols-2" items={[
          { label: 'All applications', value: number(a.total), to: '/journey' }, { label: 'In progress', value: number(a.inProgress) },
          { label: 'Selected', value: number(a.selected) }, { label: 'Not selected', value: number(a.notSelected) },
        ]} />
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-3">
        <CompanyListPanel title="Taking applications now" emptyText="Nothing is open right now" more={more(`${list}${list.includes('?') ? '&' : '?'}show=open`, 'All open')} items={jobs(data.openNow, (o) => `${lpa(o.package, 'package not given')}, ${o.deadline ? `apply by ${date(o.deadline)}` : 'no deadline set'}`)} />
        <CompanyListPanel title="Coming to campus" emptyText="No upcoming visits recorded" more={data.upcomingTotal > data.upcoming.length ? more(recordsLink({ placementYear, metric: 'companies', status: 'upcoming', department: data.department }), `All ${data.upcomingTotal}`) : undefined} items={jobs(data.upcoming, (o) => `visits ${date(o.visitDate)}`)} />
        <Panel title="Your next dates" actions={<Link to="/planner" className="text-sm font-semibold text-brand hover:underline">Planner</Link>}>
          {data.dates.length ? (
            <ul className="space-y-3">
              {data.dates.map((d) => (
                <li key={d.id}>
                  <Link className="font-semibold hover:text-brand hover:underline" to={`/openings/${d.openingId}`}>{d.title}</Link>
                  <span className="block text-sm text-ink-2">{d.kind === 'Round' ? `Assessment or interview, ${dateTime(d.at)}` : date(d.at)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="py-6 text-center text-ink-3">No deadlines or rounds coming up</p>}
        </Panel>
      </div>
      {data.roles.length > 0 && (
        <Panel title={`Roles ${where}`} description="Job titles as the companies wrote them">
          <ul className="flex flex-wrap gap-2">{data.roles.map((r) => <li key={r.title} className="rounded-lg bg-canvas px-3 py-1.5">{r.title}<span className="ml-2 text-sm text-ink-3">{plural(r.openings, 'opening')}</span></li>)}</ul>
        </Panel>
      )}
    </div>
  );
}
