import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button.jsx';
import { DataTable, Pagination } from '../../components/common/DataTable.jsx';
import { FilterSelect } from '../../components/common/Field.jsx';
import { FilterBar, PageHeader, StatGroup } from '../../components/common/Page.jsx';
import { EmptyState } from '../../components/common/States.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { CompanyCell } from '../../components/companies/CompanyCell.jsx';
import { departmentOptions } from '../../components/companies/options.js';
import { Provenance } from '../../components/insights/Provenance.jsx';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useFilters } from '../../hooks/useFilters.js';
import { branches, cutoffs, date, lpa, monthLong, number, percent, shortDepartment } from '../../utils/format.js';
import { CATEGORY, figureItems, UNAVAILABLE } from '../../utils/insights.js';

const right = { align: 'right', className: 'whitespace-nowrap' };
const company = { key: 'company', header: 'Company', cell: (r) => <><Link className="font-semibold hover:text-brand hover:underline" to={`/companies/${r.companyId}`}>{r.company}</Link><span className="block text-sm text-ink-3">{r.placementYear}</span></> };

const METRICS = {
  companies: {
    label: 'Companies', noun: 'company visit', stats: ['companiesVisited', 'companiesRecruiting', 'openings'],
    method: 'One row for each visit. A company that came in two seasons has two rows but counts once in the total. Cancelled drives are left out.',
    columns: [
      { key: 'c', header: 'Company', cell: (c) => <CompanyCell id={c._id} name={c.name} logo={c.logo} detail={`${date(c.visitDate)}, ${c.placementYear}`} /> },
      { key: 'j', header: 'Roles and eligible departments', className: 'min-w-72', cell: (c) => (c.jobs.length ? <ul className="space-y-1.5">{c.jobs.map((j) => <li key={j._id}><Link className="font-medium hover:text-brand hover:underline" to={`/openings/${j._id}`}>{j.title}</Link>, {lpa(j.package, 'package not given')}<span className="block text-sm text-ink-3">{branches(j.eligibleBranches)}{j.vacancies !== null && `, ${j.vacancies} positions`}</span></li>)}</ul> : <span className="text-ink-3">No openings recorded</span>) },
      { key: 's', header: 'Selected', align: 'right', cell: (c) => number(c.selected, UNAVAILABLE) },
      { key: 'st', header: 'Drive', cell: (c) => <StatusBadge status={c.status} /> },
      { key: 'v', header: 'Record', className: 'min-w-44', cell: (c) => <><StatusBadge status={c.verification} /><span className="mt-1 block text-sm text-ink-3">{c.source.type}{c.source.name && `: ${c.source.name}`}</span><span className="block text-sm text-ink-3">Updated {date(c.updatedAt)}</span></> },
    ],
  },
  openings: {
    label: 'Openings', noun: 'opening', stats: ['openings', 'companiesRecruiting'],
    method: 'One row for each job a visiting company brought. Positions are shown only where the company stated them.',
    columns: [
      { key: 'job', header: 'Job', className: 'min-w-52', cell: (o) => <><Link className="font-semibold hover:text-brand hover:underline" to={`/openings/${o._id}`}>{o.title}</Link><span className="block text-sm text-ink-3">{o.company}, {date(o.visitDate)}</span></> },
      { key: 'b', header: 'Eligible departments', className: 'min-w-52 text-sm', cell: (o) => branches(o.eligibleBranches) },
      { key: 'q', header: 'Eligibility', className: 'min-w-36 text-sm', cell: cutoffs },
      { key: 'p', header: 'Package', ...right, cell: (o) => lpa(o.package, 'Not disclosed') },
      { key: 'v', header: 'Positions', ...right, cell: (o) => number(o.vacancies, 'Not stated') },
    ],
  },
  selections: {
    label: 'Selections', noun: 'group', stats: ['selections', 'studentsSelected', 'acceptedOffers', 'circuitalSelections', 'nonCircuitalSelections'],
    method: 'Verified offers that were not withdrawn, grouped by company and department so that no student is named. Published totals are used only for companies without offers recorded here.',
    columns: [
      company,
      { key: 'd', header: 'Department', className: 'min-w-48', cell: (s) => <>{shortDepartment(s.department) ?? 'Not recorded'}{s.group && <span className="block text-sm text-ink-3">{CATEGORY[s.group]}</span>}</> },
      { key: 'r', header: 'Roles', cell: (s) => s.roles.join(', ') || <span className="text-ink-3">Not recorded</span> },
      { key: 'n', header: 'Selected', ...right, cell: (s) => <strong>{number(s.count)}</strong> },
      { key: 'l', header: 'Latest', className: 'whitespace-nowrap', cell: (s) => date(s.lastDate) },
      { key: 'b', header: 'Counted from', cell: (s) => (s.basis === 'offer' ? 'Verified offers' : 'Published result') },
    ],
  },
  departments: {
    label: 'Departments', noun: 'department', stats: ['studentsSelected', 'selections', 'openings'],
    method: 'Percentage is different students selected, divided by the eligible students recorded for the season. It is unavailable when only published totals exist, because they do not say how many different students there were.',
    columns: [
      { key: 'd', header: 'Department', className: 'min-w-52', cell: (d) => <><strong>{shortDepartment(d.department)}</strong><span className="block text-sm text-ink-3">{CATEGORY[d.group] ?? 'Neither category'}</span></> },
      { key: 'o', header: 'Openings for them', ...right, cell: (d) => number(d.openings, UNAVAILABLE) },
      { key: 's', header: 'Selections', ...right, cell: (d) => <>{number(d.selections, UNAVAILABLE)}{d.incomplete && <span className="block text-sm text-ink-3">May be incomplete</span>}</> },
      { key: 'st', header: 'Students', ...right, cell: (d) => number(d.studentsSelected, UNAVAILABLE) },
      { key: 'e', header: 'Eligible', ...right, cell: (d) => number(d.eligibleStudents, 'Not recorded') },
      { key: 'p', header: 'Percentage', ...right, cell: (d) => <strong>{percent(d.percentage, UNAVAILABLE)}</strong> },
    ],
  },
  packages: {
    label: 'Packages', noun: 'package', stats: ['highestPackage', 'averagePackage', 'medianPackage', 'lowestPackage'],
    method: 'Average is the total of all verified offers divided by their number. Median is the middle one. A package a company reported in its published result can only be the highest, and never enters the average.',
    columns: [
      company,
      { key: 'r', header: 'Role', cell: (p) => p.role ?? <span className="text-ink-3">Not given</span> },
      { key: 'p', header: 'Package', ...right, cell: (p) => <strong>{lpa(p.package)}</strong> },
      { key: 'n', header: 'Offers', ...right, cell: (p) => number(p.count, '–') },
      { key: 'b', header: 'Used for', cell: (p) => (p.basis === 'offer' ? 'All package figures' : 'Highest only') },
    ],
  },
};
const DEFAULTS = { metric: 'companies', placementYear: '', month: '', department: '', category: '', company: '', roleId: '', status: '', offerStatus: '', basis: '', withJobs: '', verification: '', page: 1 };
const STATUS = [{ value: 'upcoming', label: 'Coming' }, { value: 'hiring', label: 'Hiring now' }, { value: 'completed', label: 'Completed' }];
// Set by the figure that was clicked. Shown so the list is never narrower than the reader thinks.
const EXTRA = { withJobs: () => 'With openings only', basis: () => 'Recorded offers only', offerStatus: (v) => (v === 'Taken' ? 'Accepted or joined' : `Offers marked ${v}`), verification: (v) => v };

/** The records behind any figure, narrowed the same way the figure was. */
export default function Records() {
  const { placementYear, selected, seasons, meta, loading } = useSeason();
  const navigate = useNavigate();
  const [filters, setFilters] = useFilters(DEFAULTS);
  const metric = METRICS[filters.metric] ? filters.metric : 'companies';
  const view = METRICS[metric];
  // Choosing a season in the top bar replaces the one the link came with.
  const lastSeason = useRef(selected);
  useEffect(() => {
    if (lastSeason.current !== selected && !loading) setFilters({ placementYear: '', month: '' });
    lastSeason.current = selected;
  }, [selected, loading, setFilters]);
  const season = filters.placementYear === 'all' ? '' : filters.placementYear || placementYear;
  const { data, error, loading: fetching, reload } = useApi(loading ? null : '/insights/records', { ...filters, metric, placementYear: season });
  const set = (key) => (value) => setFilters({ [key]: value });
  const extras = Object.keys(EXTRA).filter((key) => filters[key]);
  const current = data?.metric === metric ? data : null;
  return (
    <>
      <button type="button" onClick={() => navigate(-1)} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink"><ArrowLeft className="size-4" aria-hidden />Back</button>
      <PageHeader title={`Records: ${view.label.toLowerCase()}`} description={view.method} />
      <FilterBar>
        <FilterSelect label="Records of" options={Object.entries(METRICS).map(([value, m]) => ({ value, label: m.label }))} value={metric} onChange={(v) => setFilters({ metric: v, offerStatus: '', basis: '', withJobs: '', status: '' })} />
        <FilterSelect label="Season" options={[{ value: 'all', label: 'All seasons' }, ...seasons.map((s) => s.name)]} value={season || 'all'} onChange={(v) => setFilters({ placementYear: v, month: '' })} />
        <FilterSelect label="Month" all="Any month" options={[...new Set([...(data?.options.months ?? []), ...(filters.month ? [filters.month] : [])])].sort().map((value) => ({ value, label: monthLong(value) }))} value={filters.month} onChange={set('month')} />
        <FilterSelect label="Department" all="All departments" options={departmentOptions(meta)} value={filters.department} onChange={set('department')} />
        <FilterSelect label="Category" all="Any category" options={[...Object.entries(CATEGORY), ['both', 'Both categories'], ['circuitalOnly', 'Circuital only'], ['nonCircuitalOnly', 'Non-circuital only']].map(([value, label]) => ({ value, label }))} value={filters.category} onChange={set('category')} />
        <FilterSelect label="Company" all="All companies" options={data?.options.companies ?? []} value={filters.company} onChange={set('company')} />
        <FilterSelect label="Role" all="All roles" options={data?.options.roles ?? []} value={filters.roleId} onChange={set('roleId')} />
        {['companies', 'openings'].includes(metric) && <FilterSelect label="Drive status" all="Visited" options={STATUS} value={filters.status} onChange={set('status')} />}
        {extras.map((key) => <Button key={key} variant="secondary" size="sm" onClick={() => setFilters({ [key]: '' })} aria-label={`Remove filter: ${EXTRA[key](filters[key])}`}>{EXTRA[key](filters[key])} ×</Button>)}
      </FilterBar>
      <div className="space-y-5">
        {current && !error && <StatGroup columns={view.stats.length > 4 ? 'sm:grid-cols-3 xl:grid-cols-5' : view.stats.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-4'} items={figureItems(current.figures, view.stats).map(({ to, ...item }) => (item.label === 'Companies visited' && filters.status ? { ...item, label: `Companies ${STATUS.find((s) => s.value === filters.status)?.label.toLowerCase()}`, help: undefined } : item))} />}
        <DataTable
          caption={view.label} columns={view.columns} rows={current?.items} loading={fetching || !current} error={error} onRetry={reload}
          empty={<EmptyState title={current?.figures.packagesHidden ? 'Packages are not shown for so few offers' : 'No records match'}>{current?.figures.packagesHidden ? 'With fewer than 3 offers in one department, a package could point to one student.' : 'Remove a filter, or choose another season.'}</EmptyState>}
          footer={<Pagination pagination={current?.pagination} noun={view.noun} onPage={(page) => setFilters({ page })} />}
        />
        {current && !error && <Provenance data={current.provenance} filters={{ placementYear: season, month: filters.month }} />}
      </div>
    </>
  );
}
