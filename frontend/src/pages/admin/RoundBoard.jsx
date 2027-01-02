import { ArrowLeft, Download, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '../../components/common/Button.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { FilterSelect, FormError, Input, NumberInput } from '../../components/common/Field.jsx';
import { FormActions, Modal } from '../../components/common/Modal.jsx';
import { FilterBar, PageHeader } from '../../components/common/Page.jsx';
import { EmptyState, ErrorState } from '../../components/common/States.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { DownloadButton } from '../../components/files/FileSection.jsx';
import { useApi } from '../../hooks/useApi.js';
import { api, downloadFrom, errorMessage } from '../../services/api.js';
import { plural, shortDepartment } from '../../utils/format.js';

function SelectDialog({ opening, count, onClose, onConfirm }) {
  const [pay, setPay] = useState(opening.package ?? '');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    if (!(await onConfirm(pay === '' ? null : Number(pay)))) setBusy(false);
  };
  return (
    <Modal title={`Select ${plural(count, 'student')}?`} size="sm" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-ink-2">Each student gets an offer under Admin Panel, Student offers. It counts in the results after you verify it there.</p>
        <NumberInput label="Package offered (LPA)" placeholder="Enter package, such as 12.5" required max="1000" value={pay} onChange={(e) => setPay(e.target.value)} />
        <FormActions onCancel={onClose} submitLabel="Select and add offers" loading={busy} />
      </form>
    </Modal>
  );
}

function AddDialog({ id, onClose, onSaved }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/openings/${id}/applicants`, { email });
      toast.success('Student added');
      onSaved();
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
    }
  };
  return (
    <Modal title="Add a student" size="sm" description="This skips the cutoffs, the deadline and the offer rules." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Student email" placeholder="Enter student's college email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <FormError>{error}</FormError>
        <FormActions onCancel={onClose} submitLabel="Add student" />
      </form>
    </Modal>
  );
}

export default function RoundBoard() {
  const { id } = useParams();
  const { data: opening, error: missing, reload: reloadOpening } = useApi(`/openings/${id}`);
  const { data, error, loading, reload } = useApi(`/openings/${id}/applicants`);
  const [picked, setPicked] = useState([]);
  const [view, setView] = useState('');
  const [round, setRound] = useState('');
  const [dialog, setDialog] = useState('');
  if (missing) return <div className="panel"><ErrorState message={missing} onRetry={reloadOpening} /></div>;

  const rounds = opening?.rounds ?? [];
  const target = round || rounds[0]?._id;
  const rows = data?.items.filter((a) => !view || a.stage === view || a.currentRound === view);
  const canChange = (a) => ['Applied', 'In rounds', 'Not selected'].includes(a.stage);
  const visible = (rows ?? []).filter(canChange).map((a) => a._id);
  const chosen = picked.filter((x) => visible.includes(x));
  const roundName = (roundId) => rounds.find((r) => r._id === roundId)?.name;

  const act = async (body, message) => {
    try {
      await api.put(`/openings/${id}/applicants`, { applicationIds: chosen, ...body });
      toast.success(`${plural(chosen.length, 'student')} ${message}`);
      setPicked([]);
      setDialog('');
      reload();
      return true;
    } catch (failure) {
      toast.error(errorMessage(failure));
      return false;
    }
  };
  const columns = [
    { key: 'pick', header: <input type="checkbox" className="size-4 accent-brand" aria-label="Choose all students shown" checked={visible.length > 0 && chosen.length === visible.length} onChange={(e) => setPicked(e.target.checked ? visible : [])} />, cell: (a) => <input type="checkbox" className="size-4 accent-brand" aria-label={`Choose ${a.student.name}`} disabled={!canChange(a)} checked={chosen.includes(a._id)} onChange={(e) => setPicked(e.target.checked ? [...chosen, a._id] : chosen.filter((x) => x !== a._id))} /> },
    { key: 'name', header: 'Student', className: 'min-w-48', cell: (a) => <><span className="font-semibold">{a.student.name}</span><span className="block text-sm text-ink-3">{a.student.email}{a.addedBy && ', added by the placement cell'}</span></> },
    { key: 'department', header: 'Department', cell: (a) => shortDepartment(a.student.department) },
    { key: 'cgpa', header: 'CGPA', align: 'right', cell: (a) => (a.card?.cgpa == null ? '–' : <>{a.card.cgpa}{!a.card.verified && <span className="block text-sm text-ink-3">not checked</span>}</>) },
    { key: 'resume', header: 'Resume', cell: (a) => (a.resumeId ? <DownloadButton file={a.resumeId} /> : a.resumeUrl ? <a href={a.resumeUrl} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">Open</a> : '–') },
    { key: 'stage', header: 'Stage', cell: (a) => <><StatusBadge status={a.stage} />{a.currentRound && <span className="mt-1 block text-sm text-ink-2">{roundName(a.currentRound)}</span>}</> },
    { key: 'attendance', header: 'Attendance', className: 'text-sm', cell: (a) => a.rounds.filter((r) => r.attendance).map((r) => <span key={r.roundId} className={`block ${r.attendance === 'Absent' ? 'text-bad' : ''}`}>{roundName(r.roundId)}: {r.attendance.toLowerCase()}</span>) },
  ];
  return (
    <>
      <Link to={`/openings/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink"><ArrowLeft className="size-4" aria-hidden />Back to the opening</Link>
      <PageHeader title="Round Board" description={opening && `${opening.originalJobTitle} at ${opening.company.name}`}>
        <Button variant="secondary" icon={UserPlus} onClick={() => setDialog('add')}>Add a student</Button>
        <Button variant="secondary" icon={Download} onClick={() => downloadFrom(`/openings/${id}/applicants.csv`, {}, 'applicants.csv').catch((e) => toast.error(errorMessage(e)))}>Export CSV</Button>
      </PageHeader>
      <FilterBar>
        <FilterSelect label="Show" all="All applicants" options={[...['Applied', 'In rounds', 'Selected', 'Not selected', 'Withdrawn'], ...rounds.map((r) => ({ value: r._id, label: `In ${r.name}` }))]} value={view} onChange={setView} />
        {rounds.length > 0 && <FilterSelect label="Round" options={rounds.map((r) => ({ value: r._id, label: r.name }))} value={target} onChange={setRound} />}
        <Button size="sm" disabled={!chosen.length || !target} onClick={() => act({ action: 'move', roundId: target }, `moved to ${roundName(target)}`)}>Move to round</Button>
        <Button size="sm" variant="secondary" disabled={!chosen.length || !target} onClick={() => act({ action: 'attendance', roundId: target, attendance: 'Present' }, 'marked present')}>Present</Button>
        <Button size="sm" variant="secondary" disabled={!chosen.length || !target} onClick={() => act({ action: 'attendance', roundId: target, attendance: 'Absent' }, 'marked absent')}>Absent</Button>
        <Button size="sm" variant="secondary" disabled={!chosen.length} onClick={() => act({ action: 'stop' }, 'marked not selected')}>Not selected</Button>
        <Button size="sm" variant="secondary" disabled={!chosen.length} onClick={() => act({ action: 'withdraw' }, 'withdrawn')}>Withdraw</Button>
        <Button size="sm" disabled={!chosen.length} onClick={() => setDialog('select')}>Select</Button>
      </FilterBar>
      <p aria-live="polite" className="mb-3 text-sm text-ink-2">{chosen.length ? `${plural(chosen.length, 'student')} chosen` : rounds.length ? 'Choose students, then an action.' : 'Add rounds with Edit on the opening’s page to move students through them.'}</p>
      <DataTable caption="Applicants" columns={columns} rows={rows} loading={loading} error={error} onRetry={reload} empty={<EmptyState title={view ? 'Nobody here' : 'No applicants yet'}>{!view && 'Students appear here when they apply, or when you add them.'}</EmptyState>} />
      {dialog === 'add' && <AddDialog id={id} onClose={() => setDialog('')} onSaved={reload} />}
      {dialog === 'select' && <SelectDialog opening={opening} count={chosen.length} onClose={() => setDialog('')} onConfirm={(pay) => act({ action: 'select', package: pay }, 'selected')} />}
    </>
  );
}
