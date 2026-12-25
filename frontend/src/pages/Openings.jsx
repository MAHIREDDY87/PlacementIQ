import { Bookmark, BookmarkCheck, Briefcase } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button, IconButton } from '../components/common/Button.jsx';
import { DataTable, Pagination } from '../components/common/DataTable.jsx';
import { FilterSelect, SearchInput } from '../components/common/Field.jsx';
import { FilterBar, PageHeader } from '../components/common/Page.jsx';
import { EmptyState } from '../components/common/States.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { departmentOptions } from '../components/companies/options.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { useFilters } from '../hooks/useFilters.js';
import { api, errorMessage } from '../services/api.js';
import { branches, cutoffs, date, lpa, money, number } from '../utils/format.js';

const DEFAULTS = { search: '', department: '', jobType: '', show: '', sort: 'newest', page: 1 };

function SaveButton({ opening }) {
  const [saved, setSaved] = useState(opening.saved);
  const toggle = async () => {
    setSaved(!saved);
    try {
      await api.put(`/openings/${opening._id}/saved`, { saved: !saved });
    } catch (error) {
      setSaved(saved);
      toast.error(errorMessage(error));
    }
  };
  return <IconButton label={saved ? `Remove ${opening.originalJobTitle} from saved` : `Save ${opening.originalJobTitle}`} aria-pressed={saved} icon={saved ? BookmarkCheck : Bookmark} className={saved ? 'text-brand' : ''} onClick={toggle} />;
}

export default function Openings() {
  const { placementYear, seasonLabel, meta, loading } = useSeason();
  const { isAdmin } = useAuth();
  const [filters, setFilters] = useFilters(DEFAULTS);
  const { data, error, loading: fetching, reload } = useApi(loading ? null : '/openings', { ...filters, placementYear, limit: 25 });
  const filtered = ['search', 'department', 'jobType', 'show'].some((k) => filters[k]);

  const columns = [
    { key: 'job', header: 'Job', className: 'min-w-56', cell: (o) => (
      <>
        <Link to={`/openings/${o._id}`} className="font-semibold hover:text-brand hover:underline">{o.originalJobTitle}</Link>
        <span className="block text-sm text-ink-3">{o.company.name}{o.jobType !== 'Full time' && `, ${o.jobType.toLowerCase()}`}</span>
      </>
    ) },
    { key: 'branches', header: 'Eligible branches', className: 'min-w-44 max-w-72 text-sm', cell: (o) => <span className="line-clamp-3" title={branches(o.eligibleBranches)}>{branches(o.eligibleBranches)}</span> },
    { key: 'cutoffs', header: 'Cutoffs', className: 'min-w-36 text-sm', cell: cutoffs },
    { key: 'package', header: 'Package', align: 'right', className: 'whitespace-nowrap', cell: (o) => <strong>{o.package === null && o.stipend ? `${money(o.stipend)} a month` : lpa(o.package, 'Not disclosed')}</strong> },
    { key: 'deadline', header: 'Apply by', className: 'whitespace-nowrap', cell: (o) => <>{date(o.applicationDeadline, '')}{o.open ? <span className="block text-sm font-medium text-good">Open now</span> : !o.applicationDeadline && <span className="text-ink-3">Not set</span>}</> },
    isAdmin
      ? { key: 'applicants', header: 'Applicants', align: 'right', cell: (o) => <Link to={`/openings/${o._id}/board`} className="font-semibold text-brand hover:underline">{number(o.applicants)}</Link> }
      : { key: 'fit', header: 'For you', cell: (o) => <StatusBadge status={o.application?.stage ?? o.fit.result} /> },
    ...(isAdmin ? [] : [{ key: 'save', header: <span className="sr-only">Save</span>, cell: (o) => <SaveButton key={`${o._id}${o.saved}`} opening={o} /> }]),
  ];

  return (
    <>
      <PageHeader title="Openings" description={`Every job companies brought in ${seasonLabel}, with who can apply and the cutoffs.`}>
        {isAdmin && <Button to="/admin/import" variant="secondary">Import openings</Button>}
      </PageHeader>
      <FilterBar>
        <SearchInput placeholder="Search jobs, companies or skills" value={filters.search} onChange={(search) => setFilters({ search })} />
        <FilterSelect label="Show" all="All openings" options={[{ value: 'open', label: 'Open now' }, ...(isAdmin ? [] : [{ value: 'eligible', label: 'I am eligible' }, { value: 'saved', label: 'Saved' }])]} value={filters.show} onChange={(show) => setFilters({ show })} />
        <FilterSelect label="Eligible department" all="Any department" options={departmentOptions(meta)} value={filters.department} onChange={(department) => setFilters({ department })} />
        <FilterSelect label="Job type" all="Any job type" options={meta?.jobTypes ?? []} value={filters.jobType} onChange={(jobType) => setFilters({ jobType })} />
        <FilterSelect label="Order" options={[{ value: 'newest', label: 'Newest first' }, { value: 'deadline', label: 'Closing soon' }, { value: 'package', label: 'Highest package' }, { value: 'company', label: 'Company name' }]} value={filters.sort} onChange={(sort) => setFilters({ sort })} />
      </FilterBar>
      <DataTable
        caption="Openings" columns={columns} rows={data?.items} loading={fetching} error={error} onRetry={reload}
        empty={<EmptyState icon={Briefcase} title={filtered ? 'No openings match' : `No openings in ${seasonLabel} yet`}>{filtered ? 'Remove a filter to see more.' : isAdmin ? 'Import the placement sheet, or add openings on a company’s page.' : 'Jobs appear here once your placement cell adds them.'}</EmptyState>}
        footer={<Pagination pagination={data?.pagination} noun="opening" onPage={(page) => setFilters({ page })} />}
      />
    </>
  );
}
