import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '../../components/common/Button.jsx';
import { DataTable, Pagination } from '../../components/common/DataTable.jsx';
import { FilterSelect } from '../../components/common/Field.jsx';
import { FilterBar } from '../../components/common/Page.jsx';
import { EmptyState } from '../../components/common/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useFilters } from '../../hooks/useFilters.js';
import { dateTime } from '../../utils/format.js';

const TYPES = { Company: 'Company', Role: 'Job role', CompanyRole: 'Company role', PlacementSeason: 'Season', PlacementResult: 'Placement result', StudentOffer: 'Student offer', User: 'Account', Submission: 'Submission', Setting: 'Settings', College: 'College', MonthlySnapshot: 'Closed month', AcademicRecord: 'Student marks' };
const VERBS = { create: 'Added', update: 'Updated', delete: 'Deleted', correct: 'Corrected', verify: 'Verified', publish: 'Published', unpublish: 'Unpublished', review: 'Reviewed', close: 'Closed', reclose: 'Closed again:', departmentGroups: 'Changed department groups of' };
const IGNORED = ['_id', 'createdAt', 'updatedAt', 'normalizedName', 'normalizedJobTitle', 'normalizedAliases', 'isDemo', 'key', 'collegeId'];

const describe = (log) => {
  const data = log.updatedData ?? log.previousData ?? {};
  return data.name ?? data.roleName ?? data.originalJobTitle ?? data.companyName ?? data.placementYear ?? '';
};
const show = (v) => (v === null || v === undefined || v === '' ? 'empty' : typeof v === 'object' ? JSON.stringify(v, null, 1) : String(v));

/** Only the fields that differ, so a correction can be read at a glance. */
function Changes({ log }) {
  const before = log.previousData ?? {};
  const after = log.updatedData ?? {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => !IGNORED.includes(k) && JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  if (!keys.length) return <p className="rounded-lg bg-canvas p-3 text-sm text-ink-2">No visible fields changed.</p>;
  const cell = 'px-3 py-2 align-top text-sm whitespace-pre-wrap break-all';
  return (
    <table className="w-full table-fixed rounded-lg bg-canvas text-left">
      <thead><tr className="text-sm text-ink-2"><th className="px-3 py-2 font-semibold">Field</th><th className="px-3 py-2 font-semibold">Before</th><th className="px-3 py-2 font-semibold">After</th></tr></thead>
      <tbody>{keys.map((k) => <tr key={k} className="border-t border-line"><td className={`${cell} font-medium`}>{k}</td><td className={cell}>{show(before[k])}</td><td className={cell}>{show(after[k])}</td></tr>)}</tbody>
    </table>
  );
}

export default function AdminAudit() {
  const [filters, setFilters] = useFilters({ entityType: '', page: 1 });
  const { data, error, loading, reload } = useApi('/admin/audit-logs', { ...filters, limit: 20 });
  const [openId, setOpenId] = useState(null);
  const columns = [
    { key: 'time', header: 'When', className: 'whitespace-nowrap', cell: (l) => dateTime(l.timestamp) },
    { key: 'action', header: 'Change', className: 'min-w-64', cell: (l) => <><span className="block font-semibold">{VERBS[l.action.split('.')[1]] ?? l.action} {(TYPES[l.entityType] ?? l.entityType).toLowerCase()}</span><span className="block text-sm text-ink-2">{describe(l)}</span></> },
    { key: 'by', header: 'By', cell: (l) => l.performedBy?.name ?? (l.performedBy === undefined ? 'Automatic' : 'Deleted account') },
    { key: 'reason', header: 'Reason', className: 'min-w-40', cell: (l) => l.reason || <span className="text-ink-3">–</span> },
    { key: 'more', header: <span className="sr-only">Details</span>, className: 'text-right', cell: (l) => <IconButton label={`${openId === l._id ? 'Hide' : 'Show'} what changed`} aria-expanded={openId === l._id} icon={ChevronDown} className={openId === l._id ? 'rotate-180' : ''} onClick={() => setOpenId((v) => (v === l._id ? null : l._id))} /> },
  ];
  return (
    <>
      <FilterBar><FilterSelect label="Record type" all="All records" options={Object.entries(TYPES).map(([value, label]) => ({ value, label }))} value={filters.entityType} onChange={(entityType) => setFilters({ entityType })} /></FilterBar>
      <DataTable caption="Audit history" columns={columns} rows={data?.items} loading={loading} error={error} onRetry={reload} renderExpanded={(l) => openId === l._id && <Changes log={l} />} empty={<EmptyState title="No changes recorded yet" />} footer={<Pagination pagination={data?.pagination} noun="entry" onPage={(page) => setFilters({ page })} />} />
    </>
  );
}
