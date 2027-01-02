import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/common/Button.jsx';
import { DataTable, Pagination } from '../../components/common/DataTable.jsx';
import { FilterSelect, FormError, Textarea } from '../../components/common/Field.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { FilterBar } from '../../components/common/Page.jsx';
import { EmptyState } from '../../components/common/States.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useFilters } from '../../hooks/useFilters.js';
import { api, errorMessage } from '../../services/api.js';
import { date } from '../../utils/format.js';

function ReviewDialog({ submission, onClose, onSaved }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const review = async (status) => {
    setBusy(status);
    setError('');
    try {
      await api.put(`/admin/submissions/${submission._id}/review`, { status, reviewNote: note });
      toast.success(`Submission ${status.toLowerCase()}`);
      onSaved();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy('');
    }
  };
  return (
    <Modal title={submission.companyName} size="sm" description={`From ${submission.submittedBy?.name ?? 'a deleted account'} on ${date(submission.createdAt)}`} onClose={onClose}>
      <div className="space-y-4">
        {submission.roleName && <p><span className="text-ink-3">Role: </span>{submission.roleName}</p>}
        <p className="whitespace-pre-line">{submission.description}</p>
        <Textarea label="Reply to the student" placeholder="Enter your reply" optional value={note} onChange={(e) => setNote(e.target.value)} />
        <p className="text-sm text-ink-3">Approving does not change official records. Add or edit the company yourself.</p>
        <FormError>{error}</FormError>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" loading={busy === 'Rejected'} disabled={Boolean(busy)} onClick={() => review('Rejected')}>Reject</Button>
          <Button loading={busy === 'Approved'} disabled={Boolean(busy)} onClick={() => review('Approved')}>Approve</Button>
        </div>
      </div>
    </Modal>
  );
}

export default function AdminSubmissions() {
  const [filters, setFilters] = useFilters({ status: '', page: 1 });
  const { data, error, loading, reload } = useApi('/admin/submissions', { ...filters, limit: 20 });
  const [reviewing, setReviewing] = useState(null);
  const columns = [
    { key: 'company', header: 'Company', className: 'min-w-44', cell: (s) => <><span className="block font-semibold">{s.companyName}</span><span className="block text-sm text-ink-3">{s.roleName}</span></> },
    { key: 'description', header: 'Details', className: 'max-w-md', cell: (s) => <span className="line-clamp-2">{s.description}</span> },
    { key: 'from', header: 'From', cell: (s) => s.submittedBy?.name },
    { key: 'date', header: 'Sent', className: 'whitespace-nowrap', cell: (s) => date(s.createdAt) },
    { key: 'status', header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
    { key: 'action', header: <span className="sr-only">Actions</span>, className: 'text-right', cell: (s) => (s.status === 'Pending' ? <Button size="sm" onClick={() => setReviewing(s)}>Review</Button> : <span className="text-sm text-ink-3">By {s.reviewedBy?.name}</span>) },
  ];
  return (
    <>
      <FilterBar><FilterSelect label="Status" all="All submissions" options={['Pending', 'Approved', 'Rejected']} value={filters.status} onChange={(status) => setFilters({ status })} /></FilterBar>
      <DataTable caption="Student submissions" columns={columns} rows={data?.items} loading={loading} error={error} onRetry={reload} empty={<EmptyState title="No submissions">Students can report missing or incorrect information from their profile.</EmptyState>} footer={<Pagination pagination={data?.pagination} noun="submission" onPage={(page) => setFilters({ page })} />} />
      {reviewing && <ReviewDialog submission={reviewing} onClose={() => setReviewing(null)} onSaved={reload} />}
    </>
  );
}
