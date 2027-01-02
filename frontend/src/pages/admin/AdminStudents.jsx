import { useState } from 'react';
import { toast } from 'sonner';
import { Avatar } from '../../components/common/Avatar.jsx';
import { Button } from '../../components/common/Button.jsx';
import { DataTable, Pagination } from '../../components/common/DataTable.jsx';
import { FilterSelect, SearchInput, Textarea } from '../../components/common/Field.jsx';
import { ConfirmDialog, Modal } from '../../components/common/Modal.jsx';
import { DefinitionList, FilterBar } from '../../components/common/Page.jsx';
import { EmptyState } from '../../components/common/States.jsx';
import { ordinal, ScoresTable } from '../../components/files/CourseCard.jsx';
import { scoresOf, titleOf } from '../../components/files/Educations.jsx';
import { FileList } from '../../components/files/FileSection.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useFilters } from '../../hooks/useFilters.js';
import { api, errorMessage } from '../../services/api.js';
import { date, shortDepartment } from '../../utils/format.js';

const shown = (v, unit = '') => (v === null || v === undefined ? 'Not filled in' : `${v}${unit}`);

function StudentDialog({ student, onClose, onSaved }) {
  const { marks, files } = student;
  const [hold, setHold] = useState(marks?.hold ?? '');
  const [removing, setRemoving] = useState(false);
  const save = async (body, message) => {
    try {
      await api.put(`/marks/${student._id}`, body);
      toast.success(message);
      onSaved();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  if (removing) return <ConfirmDialog title="Remove the check?" confirmLabel="Remove check" onClose={onClose} onConfirm={() => save({ verified: false }, 'Check removed')}>The marks will show as not checked.</ConfirmDialog>;
  return (
    <Modal title={student.name} description={`${student.department}, ${student.graduationYear ?? 'year not set'}`} size="lg" onClose={onClose}>
      <div className="space-y-5">
        <DefinitionList items={[
          ['CGPA', shown(marks?.cgpa)], ['Active backlogs', shown(marks?.activeBacklogs)], ['Class 10', shown(marks?.tenthPercent, '%')], ['Class 12 or diploma', shown(marks?.twelfthPercent, '%')],
          ['Program', marks?.program || 'Not filled in'], ['Branch', marks?.branch || 'Not filled in'], ['Roll number', marks?.rollNumber || 'Not filled in'], ['Current semester', marks?.currentSemester ? ordinal(marks.currentSemester) : 'Not filled in'],
          ['Phone', marks?.phone || 'Not filled in'],
          ['Marks checked', marks?.verifiedAt ? date(marks.verifiedAt) : 'Not yet'],
        ]} />
        {marks?.semesters?.length > 0 && (
          <div>
            <h3 className="mb-2 font-bold">Semester wise scores</h3>
            <ScoresTable semesters={marks.semesters} count={marks.semesters.length} files={files} />
          </div>
        )}
        {marks?.educations?.length > 0 && (
          <div>
            <h3 className="mb-2 font-bold">Previous educations</h3>
            <ul className="divide-y divide-line">
              {marks.educations.map((e) => (
                <li key={e._id} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2.5">
                  <span className="min-w-0"><span className="font-semibold">{titleOf(e)}</span> {e.endYear && `${e.startYear} - ${e.endYear}`}<span className="block text-sm text-ink-2">{[e.institution, e.board, e.educationType].filter(Boolean).join(', ')}</span></span>
                  <span className="font-medium">{scoresOf(e).map(([value, unit]) => (unit === '%' ? `${value}%` : `${value} ${unit === 'MARKS' ? 'marks' : unit}`)).join(', ') || 'Marks not filled in'}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {marks?.gaps?.length > 0 && (
          <div>
            <h3 className="mb-2 font-bold">Education gaps</h3>
            <ul className="space-y-1">{marks.gaps.map((g) => <li key={g._id}><span className="font-semibold">{g.startYear} - {g.endYear}</span> {g.reason}</li>)}</ul>
          </div>
        )}
        <div>
          <h3 className="mb-2 font-bold">Uploaded files</h3>
          {files.length ? <FileList files={files} showKind /> : <p className="text-ink-2">Nothing uploaded yet.</p>}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line pt-5">
          {marks?.verifiedAt ? <Button variant="secondary" onClick={() => setRemoving(true)}>Remove check</Button> : <Button disabled={!marks || marks.cgpa === null} onClick={() => save({ verified: true }, 'Marks checked')}>Marks are correct</Button>}
        </div>
        <div className="border-t border-line pt-5">
          <Textarea label="Stop this student from applying" placeholder="Enter the reason" hint="Write the reason. The student sees it. Clear the box to let them apply again." maxLength={300} value={hold} onChange={(e) => setHold(e.target.value)} />
          <Button className="mt-3" variant="secondary" disabled={hold.trim() === (marks?.hold ?? '')} onClick={() => save({ hold }, hold.trim() ? 'Student can no longer apply' : 'Student can apply again')}>{hold.trim() || !marks?.hold ? 'Save reason' : 'Let them apply'}</Button>
        </div>
      </div>
    </Modal>
  );
}

export default function AdminStudents() {
  const [filters, setFilters] = useFilters({ search: '', show: '', page: 1 });
  const { data, error, loading, reload } = useApi('/marks', filters);
  const [student, setStudent] = useState(null);
  const columns = [
    { key: 'name', header: 'Student', className: 'min-w-48', cell: (s) => <span className="flex items-center gap-3"><Avatar id={s._id} name={s.name} photoAt={s.photoAt} /><span><button type="button" className="text-left font-semibold hover:text-brand hover:underline" onClick={() => setStudent(s)}>{s.name}</button><span className="block text-sm text-ink-3">{s.email}</span></span></span> },
    { key: 'department', header: 'Department', cell: (s) => shortDepartment(s.department) },
    { key: 'cgpa', header: 'CGPA', align: 'right', cell: (s) => s.marks?.cgpa ?? '–' },
    { key: 'backlogs', header: 'Backlogs', align: 'right', cell: (s) => s.marks?.activeBacklogs ?? '–' },
    { key: 'tenth', header: 'Class 10', align: 'right', cell: (s) => shown(s.marks?.tenthPercent, '%').replace('Not filled in', '–') },
    { key: 'twelfth', header: 'Class 12', align: 'right', cell: (s) => shown(s.marks?.twelfthPercent, '%').replace('Not filled in', '–') },
    { key: 'files', header: 'Files', align: 'right', cell: (s) => s.files.length },
    { key: 'state', header: 'State', cell: (s) => (s.marks?.hold ? <span className="font-medium text-bad">Cannot apply</span> : s.marks?.verifiedAt ? <span className="font-medium text-good">Checked</span> : <span className="text-ink-3">Not checked</span>) },
    { key: 'open', header: <span className="sr-only">Actions</span>, cell: (s) => <Button size="sm" variant="secondary" onClick={() => setStudent(s)}>Review</Button> },
  ];
  return (
    <>
      <FilterBar>
        <SearchInput placeholder="Search by name or email" value={filters.search} onChange={(search) => setFilters({ search })} />
        <FilterSelect label="Show" all="All students" options={[{ value: 'unchecked', label: 'Marks to check' }, { value: 'hold', label: 'Cannot apply' }]} value={filters.show} onChange={(show) => setFilters({ show })} />
      </FilterBar>
      <DataTable caption="Students" columns={columns} rows={data?.items} loading={loading} error={error} onRetry={reload} empty={<EmptyState title="No students here" />} footer={<Pagination pagination={data?.pagination} noun="student" onPage={(page) => setFilters({ page })} />} />
      {student && <StudentDialog student={student} onClose={() => setStudent(null)} onSaved={reload} />}
    </>
  );
}
