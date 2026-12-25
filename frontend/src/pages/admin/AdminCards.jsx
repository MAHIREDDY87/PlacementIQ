import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/common/Button.jsx';
import { DataTable, Pagination } from '../../components/common/DataTable.jsx';
import { FilterSelect, SearchInput, Textarea } from '../../components/common/Field.jsx';
import { ConfirmDialog, Modal } from '../../components/common/Modal.jsx';
import { DefinitionList, FilterBar } from '../../components/common/Page.jsx';
import { EmptyState } from '../../components/common/States.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useFilters } from '../../hooks/useFilters.js';
import { api, errorMessage } from '../../services/api.js';
import { date, shortDepartment } from '../../utils/format.js';

const shown = (v, unit = '') => (v === null || v === undefined ? 'Not filled in' : `${v}${unit}`);

function CardDialog({ student, onClose, onSaved }) {
  const { card } = student;
  const [hold, setHold] = useState(card?.hold ?? '');
  const [removing, setRemoving] = useState(false);
  const save = async (body, message) => {
    try {
      await api.put(`/career-cards/${student._id}`, body);
      toast.success(message);
      onSaved();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  if (removing) return <ConfirmDialog title="Remove the check?" confirmLabel="Remove check" onClose={onClose} onConfirm={() => save({ verified: false }, 'Check removed')}>The marks will show as not checked.</ConfirmDialog>;
  return (
    <Modal title={student.name} description={`${student.department}, ${student.graduationYear ?? 'year not set'}`} onClose={onClose}>
      <div className="space-y-5">
        <DefinitionList items={[
          ['CGPA', shown(card?.cgpa)], ['Active backlogs', shown(card?.activeBacklogs)], ['Class 10', shown(card?.tenthPercent, '%')], ['Class 12 or diploma', shown(card?.twelfthPercent, '%')],
          ['Phone', card?.phone || 'Not filled in'], ['Skills', card?.skills.join(', ') || 'Not filled in'],
          ['Resumes', card?.resumes.length ? card.resumes.map((r) => <a key={r.url} href={r.url} target="_blank" rel="noreferrer" className="block text-brand hover:underline">{r.label}</a>) : 'None'],
          ['Marks checked', card?.verifiedAt ? date(card.verifiedAt) : 'Not yet'],
        ]} />
        <div className="flex flex-wrap gap-2">
          {card?.verifiedAt ? <Button variant="secondary" onClick={() => setRemoving(true)}>Remove check</Button> : <Button disabled={!card || card.cgpa === null} onClick={() => save({ verified: true }, 'Marks checked')}>Marks are correct</Button>}
        </div>
        <div className="border-t border-line pt-5">
          <Textarea label="Stop this student from applying" hint="Write the reason. The student sees it. Clear the box to let them apply again." maxLength={300} value={hold} onChange={(e) => setHold(e.target.value)} />
          <Button className="mt-3" variant="secondary" disabled={hold.trim() === (card?.hold ?? '')} onClick={() => save({ hold }, hold.trim() ? 'Student can no longer apply' : 'Student can apply again')}>{hold.trim() || !card?.hold ? 'Save reason' : 'Let them apply'}</Button>
        </div>
      </div>
    </Modal>
  );
}

export default function AdminCards() {
  const [filters, setFilters] = useFilters({ search: '', show: '', page: 1 });
  const { data, error, loading, reload } = useApi('/career-cards', filters);
  const [student, setStudent] = useState(null);
  const columns = [
    { key: 'name', header: 'Student', className: 'min-w-48', cell: (s) => <><button type="button" className="font-semibold hover:text-brand hover:underline" onClick={() => setStudent(s)}>{s.name}</button><span className="block text-sm text-ink-3">{s.email}</span></> },
    { key: 'department', header: 'Department', cell: (s) => shortDepartment(s.department) },
    { key: 'cgpa', header: 'CGPA', align: 'right', cell: (s) => s.card?.cgpa ?? '–' },
    { key: 'backlogs', header: 'Backlogs', align: 'right', cell: (s) => s.card?.activeBacklogs ?? '–' },
    { key: 'tenth', header: 'Class 10', align: 'right', cell: (s) => shown(s.card?.tenthPercent, '%').replace('Not filled in', '–') },
    { key: 'twelfth', header: 'Class 12', align: 'right', cell: (s) => shown(s.card?.twelfthPercent, '%').replace('Not filled in', '–') },
    { key: 'state', header: 'State', cell: (s) => (s.card?.hold ? <span className="font-medium text-bad">Cannot apply</span> : s.card?.verifiedAt ? <span className="font-medium text-good">Checked</span> : <span className="text-ink-3">Not checked</span>) },
    { key: 'open', header: <span className="sr-only">Actions</span>, cell: (s) => <Button size="sm" variant="secondary" onClick={() => setStudent(s)}>Review</Button> },
  ];
  return (
    <>
      <FilterBar>
        <SearchInput placeholder="Search by name or email" value={filters.search} onChange={(search) => setFilters({ search })} />
        <FilterSelect label="Show" all="All students" options={[{ value: 'unchecked', label: 'Marks to check' }, { value: 'hold', label: 'Cannot apply' }]} value={filters.show} onChange={(show) => setFilters({ show })} />
      </FilterBar>
      <DataTable caption="Students" columns={columns} rows={data?.items} loading={loading} error={error} onRetry={reload} empty={<EmptyState title="No students here" />} footer={<Pagination pagination={data?.pagination} noun="student" onPage={(page) => setFilters({ page })} />} />
      {student && <CardDialog student={student} onClose={() => setStudent(null)} onSaved={reload} />}
    </>
  );
}
