import { Download, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext.jsx';
import { api, errorMessage } from '../../services/api.js';
import { ACCEPT, fileProblem, uploadDocument } from '../../utils/files.js';
import { estimateSemester, MAX_SEMESTERS, rollFromEmail } from '../../utils/gradesheet.js';
import { Button, IconButton } from '../common/Button.jsx';
import { FormError, Input, NumberInput, Select } from '../common/Field.jsx';
import { ConfirmDialog, FormActions, Modal } from '../common/Modal.jsx';
import { downloadDocument, EducationEntry, EntryHeading, Marksheet } from './EducationEntry.jsx';

export const ordinal = (n) => `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n] ?? 'th'}`;
const points = (v) => (v === null || v === undefined ? '' : v.toFixed(2));
const SCORES = [['Cgpa', (s) => points(s?.cgpa)], ['Sgpa', (s) => points(s?.sgpa)], ['Ongoing Backlogs', (s) => s?.ongoingBacklogs ?? ''], ['Total Backlogs', (s) => s?.totalBacklogs ?? '']];
const currentOf = (marks, user) => marks.currentSemester ?? estimateSemester(user.graduationYear);

/** Semesters across, scores down. Without onUpload it is for reading only. */
export function ScoresTable({ semesters, count, files, onUpload, onRemove, uploading }) {
  const numbers = Array.from({ length: count }, (_, i) => i + 1);
  const cell = 'min-w-24 border-l border-line px-3 text-center tabular-nums';
  const side = 'sticky left-0 w-44 min-w-32 bg-canvas px-4 py-4 text-left font-semibold text-ink-2';
  return (
    <div className="overflow-x-auto rounded-lg border-2 border-line">
      <table className="w-full">
        <caption className="sr-only">Semester wise scores</caption>
        <thead><tr><th scope="col" className={side}>Semester</th>{numbers.map((n) => <th key={n} scope="col" className={`${cell} font-semibold text-ink-2`}>{n}</th>)}</tr></thead>
        <tbody>
          {SCORES.map(([label, value]) => (
            <tr key={label} className="border-t border-line"><th scope="row" className={side}>{label}</th>{numbers.map((n) => <td key={n} className={cell}>{value(semesters[n - 1])}</td>)}</tr>
          ))}
          <tr className="border-t border-line">
            <th scope="row" className={side}>Attached Documents</th>
            {numbers.map((n) => {
              const file = files.find((f) => f.semester === n);
              return (
                <td key={n} className={cell}>
                  {file ? (
                    <span className="inline-flex">
                      <IconButton label={`Download semester ${n} grade sheet`} icon={Download} className="text-brand!" onClick={() => downloadDocument(file)} />
                      {onRemove && <IconButton label={`Remove semester ${n} grade sheet`} icon={Trash2} onClick={() => onRemove(file)} />}
                    </span>
                  ) : onUpload && <IconButton label={`Upload semester ${n} grade sheet`} icon={Upload} className="text-brand!" loading={uploading === n} disabled={uploading !== null} onClick={() => onUpload(n)} />}
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** What the grade sheets say: { results: [{ semester, sgpa, cgpa, backlogs }], details }. */
async function readFiles(files) {
  const { readGradesheet } = await import('../../utils/readGradesheet.js');
  const read = await Promise.all(files.map(async (f) => readGradesheet((await api.get(`/documents/${f._id}/download`, { responseType: 'arraybuffer' })).data, f.contentType, f.semester)));
  return { results: read.flatMap((r) => r.results), details: Object.assign({}, ...read.map((r) => r.details)), isWhole: files.some((f) => !f.semester) };
}
const NOTHING = { results: [], details: {} };

const SEMESTERS = Array.from({ length: MAX_SEMESTERS }, (_, i) => ({ value: String(i + 1), label: ordinal(i + 1) }));
const COLUMNS = [['cgpa', 'Cgpa'], ['sgpa', 'Sgpa'], ['ongoingBacklogs', 'Ongoing backlogs'], ['totalBacklogs', 'Total backlogs']];
const isScore = (key) => key === 'cgpa' || key === 'sgpa';
const isValid = (key, v) => (isScore(key) ? v.trim() !== '' && Number(v) >= 0 && Number(v) <= 10 : v.trim() === '' || (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 100));
/** Numbers read from a sheet replace those there. What it does not say is kept. */
const merge = (rows, results) => rows.map((row, i) => results.filter((r) => r.semester === i + 1).reduce((next, r) => Object.fromEntries(COLUMNS.map(([key]) => [key, r[key] === null ? next[key] : String(r[key])])), row));

/**
 * The semester the student is in, after reading a sheet. A sheet of the whole course decides it: with four semesters
 * on it, only those four are shown. One that covers a single semester never hides the others.
 */
function semesterAfter(marks, user, { results, isWhole }, files) {
  const saved = currentOf(marks, user);
  if (!results.length) return saved;
  const read = [...new Set(results.map((r) => r.semester))].sort((a, b) => a - b);
  const next = read.at(-1) + 1;
  const attached = Math.max(0, ...files.map((f) => f.semester ?? 0)) + 1;
  if (!isWhole) return Math.max(saved ?? 0, next);
  if (read.every((n, i) => n === i + 1) && (read.length > 1 || !marks.semesters.length)) return Math.max(next, attached);
  return Math.max(marks.currentSemester ?? 0, next, attached);
}

/** The form filled in from what is saved, then the grade sheet, then the student's own account. */
function startingForm(marks, user, files, found = NOTHING) {
  const { results, details } = found;
  const saved = SEMESTERS.map((_, i) => Object.fromEntries(COLUMNS.map(([key]) => [key, String(marks.semesters[i]?.[key] ?? (isScore(key) ? '' : 0))])));
  return {
    info: {
      program: marks.program || details.program || 'B.Tech', branch: marks.branch || details.branch || user.department || '', rollNumber: marks.rollNumber || details.rollNumber || rollFromEmail(user.email),
      startYear: String(marks.startYear ?? (user.graduationYear ? user.graduationYear - 4 : '')), current: String(semesterAfter(marks, user, found, files) ?? ''), phone: marks.phone,
    },
    rows: merge(saved, results),
  };
}
const finished = ({ info, rows }) => rows.slice(0, Math.max(0, Number(info.current) - 1));
const allValid = (rows) => rows.every((row) => COLUMNS.every(([key]) => isValid(key, row[key])));
const saveForm = (form) => api.put('/marks/mine/course', {
  program: form.info.program, branch: form.info.branch, rollNumber: form.info.rollNumber, startYear: form.info.startYear ? Number(form.info.startYear) : null, phone: form.info.phone, currentSemester: Number(form.info.current),
  semesters: finished(form).map((row) => Object.fromEntries(COLUMNS.map(([key]) => [key, row[key].trim() === '' ? (isScore(key) ? null : 0) : Number(row[key])]))),
});
const noteFor = (results) => {
  const found = new Set(results.map((r) => r.semester)).size;
  return found ? `Read ${found} ${found === 1 ? 'semester' : 'semesters'} from your grade sheet. Fill in what is missing, check every number, then save.` : 'The scores could not be read from this file. Type them from your grade sheet.';
};

function EditDialog({ marks, files, onClose, onSaved }) {
  const { user } = useAuth();
  // Every row is kept, so changing the semester never loses a number.
  const [{ info, rows }, setForm] = useState(() => startingForm(marks, user, files));
  const [note, setNote] = useState('');
  const [reading, setReading] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const shown = finished({ info, rows });
  const setRows = (change) => setForm((old) => ({ ...old, rows: change(old.rows) }));
  const set = (key) => (e) => setForm({ rows, info: { ...info, [key]: e.target.value } });

  const read = async () => {
    setReading(true);
    const found = await readFiles(files).catch(() => NOTHING);
    const { results } = found;
    setForm((old) => ({ info: { ...old.info, current: results.length ? String(semesterAfter(marks, user, found, files)) : old.info.current }, rows: merge(old.rows, results) }));
    setNote(noteFor(results));
    setReading(false);
  };
  const submit = async (e) => {
    e.preventDefault();
    setChecked(true);
    if (!info.current) return setError('Choose the semester you are in now.');
    if (info.startYear && !/^20\d\d$/.test(info.startYear)) return setError('Enter the year you joined, such as 2023.');
    if (!allValid(shown)) return setError(`Fill in the Cgpa and Sgpa of every semester up to the ${ordinal(shown.length)}, from 0 to 10. Backlogs are whole numbers.`);
    setBusy(true);
    setError('');
    try {
      await saveForm({ info, rows });
      toast.success('Course details saved');
      onSaved();
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
    return undefined;
  };
  return (
    <Modal title="Edit Info" description="Your course and the scores of every semester you finished." size="lg" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input label="Program/Degree" placeholder="Enter degree, such as B.Tech" maxLength={60} value={info.program} onChange={set('program')} />
          <Input label="Branch/Specialization" placeholder="Enter your branch" maxLength={100} value={info.branch} onChange={set('branch')} />
          <Input label="Institutional Roll No." placeholder="Enter your roll number" maxLength={30} value={info.rollNumber} onChange={set('rollNumber')} />
          <NumberInput label="Year you joined" placeholder="Enter year, such as 2023" step="1" value={info.startYear} onChange={set('startYear')} />
          <Select label="Current Semester" placeholder="Choose a semester" options={[...SEMESTERS, { value: '11', label: 'All 10 finished' }]} value={info.current} onChange={set('current')} />
          <Input label="Phone" placeholder="Enter phone number" type="tel" optional maxLength={18} value={info.phone} onChange={set('phone')} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-sm text-ink-2">{reading ? 'Reading your grade sheet…' : note}</p>
          {files.length > 0 && <Button variant="secondary" size="sm" loading={reading} onClick={read}>Read from my grade sheet</Button>}
        </div>
        {shown.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-line-strong">
            <table className="w-full text-left">
              <caption className="sr-only">Scores of each semester</caption>
              <thead><tr className="border-b border-line-strong bg-canvas text-sm"><th scope="col" className="px-3 py-2.5 font-semibold">Semester</th>{COLUMNS.map(([key, label]) => <th key={key} scope="col" className="px-2 py-2.5 font-semibold">{label}</th>)}</tr></thead>
              <tbody>
                {shown.map((row, i) => (
                  <tr key={SEMESTERS[i].value} className="border-b border-line last:border-0">
                    <th scope="row" className="px-3 py-2 font-semibold">{i + 1}</th>
                    {COLUMNS.map(([key, label]) => (
                      <td key={key} className="px-2 py-2">
                        <input
                          type="number" min="0" step="any" inputMode="decimal" placeholder={isScore(key) ? label : '0'} className="control w-full min-w-18" aria-label={`Semester ${i + 1} ${label}`} aria-invalid={(checked && !isValid(key, row[key])) || undefined}
                          value={row[key]} onChange={(e) => { const { value } = e.target; setRows((old) => old.map((r, n) => (n === i ? { ...r, [key]: value } : r))); }}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <FormError>{error}</FormError>
        <FormActions onCancel={onClose} submitLabel="Save" loading={busy} />
      </form>
    </Modal>
  );
}

/** The student's course, CGPA and semester wise scores. `files` are all their B.Tech grade sheets. */
export function CourseCard({ marks, files, onChanged }) {
  const { user } = useAuth();
  const input = useRef(null);
  const target = useRef(null);
  const [uploading, setUploading] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [editing, setEditing] = useState(false);
  const current = currentOf(marks, user);
  const count = Math.max(0, (current ?? 1) - 1);
  const startYear = marks.startYear ?? (user.graduationYear ? user.graduationYear - 4 : null);

  // A new grade sheet is read once and its scores go straight into the table. So does one uploaded before, while the table is empty.
  const [note, setNote] = useState('');
  const seen = useRef(marks.currentSemester ? files.map((f) => f._id) : []);
  const latest = useRef(null);
  latest.current = { marks, user, files, onChanged };
  useEffect(() => {
    let fresh = files.filter((f) => !seen.current.includes(f._id));
    const isDeleted = seen.current.some((id) => !files.some((f) => f._id === id));
    seen.current = files.map((f) => f._id);
    // After a deletion the table shows what the grade sheets still there say.
    const again = !fresh.length && isDeleted;
    if (again) {
      setNote('');
      if (files.some((f) => !f.semester)) fresh = files;
    }
    if (!fresh.length) return;
    setNote('Reading your marksheet…');
    readFiles(fresh).catch(() => NOTHING).then(async (found) => {
      // Deleted while it was being read.
      if (!fresh.some((f) => latest.current.files.some((g) => g._id === f._id))) return undefined;
      if (!found.results.length) return setNote(again ? '' : 'No scores could be read from this file. It may be a scan or a photo. Upload the PDF your college gives, or type the scores in Edit Info.');
      const now = latest.current;
      const form = startingForm(now.marks, now.user, now.files, found);
      const missing = finished(form).some((row) => !row.sgpa || !row.cgpa);
      try {
        await saveForm(form);
        toast.success('Scores filled in from your marksheet');
        setNote(missing ? 'Your marksheet does not show every score. Upload the missing semesters, or type them in Edit Info.' : '');
        now.onChanged();
      } catch (error) {
        setNote(errorMessage(error));
      }
      return undefined;
    });
  }, [files]);

  const attach = async (file) => {
    const wrong = fileProblem(file);
    if (wrong) return toast.error(wrong);
    setUploading(target.current);
    try {
      await uploadDocument(file, { kind: 'btech', semester: target.current });
      toast.success(`${file.name} attached to semester ${target.current}`);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setUploading(null);
    }
    return undefined;
  };
  const details = [
    ['Institution', user.college.name], ['Department', user.department], ['Program/Degree', marks.program || 'B.Tech'], ['Branch/Specialization', marks.branch || user.department],
    ['Current Semester', current && ordinal(current)], ['Institutional Roll No.', marks.rollNumber || rollFromEmail(user.email)], ['Passout Batch', user.graduationYear],
  ];
  return (
    <section className="panel min-w-0 p-5 sm:p-6" aria-labelledby="course-title">
      <h2 id="course-title" className="mb-6 text-lg font-bold">Current/Most Recent Course</h2>
      <EducationEntry
        title={(user.department ?? 'Department not set').replaceAll(' and ', ' & ')} verified={Boolean(marks.verifiedAt)} details={details} onEdit={() => setEditing(true)}
        years={user.graduationYear && (startYear ? `${startYear} - ${user.graduationYear}` : user.graduationYear)}
        scores={marks.cgpa === null ? [] : [[marks.cgpa, 'CGPA'], [Number((marks.cgpa * 10).toFixed(2)), '%']]}
      >
        <EntryHeading required>Semester wise scores</EntryHeading>
        {count > 0 ? (
          <ScoresTable semesters={marks.semesters} count={count} files={files} uploading={uploading} onUpload={(n) => { target.current = n; input.current.click(); }} onRemove={setRemoving} />
        ) : <p className="text-ink-2">{current ? 'You have no finished semester yet.' : 'Press Edit Info and choose the semester you are in.'}</p>}
        <p role="status" className={note ? 'mt-3 text-sm text-ink-2' : ''}>{note}</p>
        {!marks.currentSemester && !note && <p className="mt-3 text-sm text-ink-2">Not saved yet. Upload your marksheet, or press Edit Info to type your scores.</p>}
        <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-label="Grade sheet of one semester" onChange={(e) => { const [file] = e.target.files; e.target.value = ''; if (file) attach(file); }} />
        <Marksheet name="B.Tech" required files={files.filter((f) => !f.semester)} params={{ kind: 'btech' }} clears={files.filter((f) => !f.semester).length > 1 ? 'The scores will be read again from your other marksheet.' : 'Its scores are cleared from the table too. Semesters with their own grade sheet stay.'} onChanged={onChanged} />
      </EducationEntry>
      {editing && <EditDialog marks={marks} files={files} onClose={() => setEditing(false)} onSaved={onChanged} />}
      {removing && (
        <ConfirmDialog title={`Remove the semester ${removing.semester} grade sheet?`} confirmLabel="Remove file" onClose={() => setRemoving(null)} onConfirm={async () => { await api.delete(`/documents/${removing._id}`); toast.success('File removed'); onChanged(); }}>
          {files.some((f) => !f.semester) ? 'The scores will be read again from your marksheet.' : 'The scores of this semester are cleared too.'} Your placement cell will need to check your marks again.
        </ConfirmDialog>
      )}
    </section>
  );
}
