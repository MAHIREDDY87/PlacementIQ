import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../services/api.js';
import { Button, IconButton } from '../common/Button.jsx';
import { FormError, Input, NumberInput, Select } from '../common/Field.jsx';
import { ConfirmDialog, FormActions, Modal } from '../common/Modal.jsx';
import { EducationEntry, Marksheet } from './EducationEntry.jsx';

const FIXED = { twelfth: { title: 'CLASS XII', program: '12th', percent: 'twelfthPercent' }, tenth: { title: 'CLASS X', program: '10th', percent: 'tenthPercent' } };
export const titleOf = (e) => FIXED[e.level]?.title ?? e.title;
export const scoresOf = (e) => ((e.percentage ?? null) === null ? [] : [...(e.scoreType === 'Percentage' ? [] : [[`${e.obtained}/${e.total}`, e.scoreType === 'Marks' ? 'MARKS' : 'CGPA']]), [e.percentage, '%']]);

const LABELS = [['institution', 'institution'], ['board', 'board'], ['startYear', 'years']];
/** Fills class 10 or class 12 from its marksheet: the marks beside Edit Info and the details below. Returns what the student still has to add. */
async function fillFrom(file, entry, isThere) {
  const { readClassSheet } = await import('../../utils/readGradesheet.js');
  const { score, details } = await readClassSheet((await api.get(`/documents/${file._id}/download`, { responseType: 'arraybuffer' })).data, file.contentType, entry.level);
  if (!isThere()) return '';
  if (!score && !Object.keys(details).length) return 'Nothing could be read from this file. Press Edit Info to type your marks and details.';
  const { isEmpty, ...old } = entry;
  const next = {
    institution: '', board: '', branch: 'NA', startYear: null, endYear: null, scoreType: 'Marks', obtained: null, total: null, percentage: null, program: FIXED[entry.level].program, educationType: 'Full Time',
    ...old, ...details, ...score,
  };
  await api.put('/marks/mine/educations', next);
  const missing = [...((next.percentage ?? null) === null ? ['marks'] : []), ...LABELS.filter(([key]) => !next[key]).map(([, label]) => label)];
  return missing.length ? `Not found on your marksheet: ${missing.join(', ')}. Add ${missing.join() === 'institution' || missing.join() === 'board' ? 'it' : 'them'} in Edit Info.` : '';
}

/** Every other education, then class 12 and class 10, which are always there. */
const listOf = (marks) => [
  ...marks.educations.filter((e) => e.level === 'other').sort((a, b) => b.endYear - a.endYear),
  ...Object.keys(FIXED).map((level) => marks.educations.find((e) => e.level === level) ?? { level, isEmpty: true }),
];

const yearsProblem = (from, to) => {
  if (![from, to].every((y) => /^(19[7-9]|20\d)\d$/.test(y))) return 'Enter both years, such as 2021 and 2023.';
  return Number(to) < Number(from) ? 'The last year cannot be before the first.' : '';
};

/** Saves with `run`, and keeps the message when it fails. */
function useSave(onSaved, onClose) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (path, body, message) => {
    setBusy(true);
    setError('');
    try {
      await api.put(path, body);
      toast.success(message);
      onSaved();
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  };
  return { error, setError, busy, save };
}

function EducationDialog({ entry, onClose, onSaved }) {
  const fixed = FIXED[entry.level];
  const text = (v) => String(v ?? '');
  const [form, setForm] = useState({
    title: text(entry.title), institution: text(entry.institution), board: text(entry.board), program: entry.program ?? fixed?.program ?? '', branch: entry.branch ?? 'NA', educationType: entry.educationType ?? 'Full Time',
    startYear: text(entry.startYear), endYear: text(entry.endYear), scoreType: entry.scoreType ?? 'Marks', obtained: text(entry.obtained), total: text(entry.total), percentage: text(entry.percentage),
  });
  const { error, setError, busy, save } = useSave(onSaved, onClose);
  const bind = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
  const given = (key) => form[key].trim() !== '';
  const num = (key) => (given(key) ? Number(form[key]) : null);
  const byMarks = form.scoreType === 'Marks';

  const submit = (e) => {
    e.preventDefault();
    const needed = [!fixed && 'title', 'institution', 'board'].filter(Boolean);
    if (!needed.every(given)) return setError(`Fill in the ${fixed ? '' : 'course name, '}institution and board or university.`);
    const years = yearsProblem(form.startYear, form.endYear);
    if (years) return setError(years);
    if (form.scoreType !== 'Percentage' && (!given('obtained') || !(num('total') > 0) || num('obtained') > num('total'))) return setError('Enter your score and the maximum. Your score cannot be higher than the maximum.');
    if (!byMarks && (!given('percentage') || num('percentage') > 100)) return setError('Enter the percentage, from 0 to 100.');
    return save('/marks/mine/educations', { ...form, _id: entry._id, level: entry.level, startYear: num('startYear'), endYear: num('endYear'), obtained: num('obtained'), total: num('total'), percentage: byMarks ? null : num('percentage') }, 'Education saved');
  };
  return (
    <Modal title={fixed ? fixed.title : entry._id ? 'Edit education' : 'Add New Education'} description={fixed || entry._id ? undefined : 'A diploma, an earlier degree, or anything else before your current course.'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {!fixed && <Input label="Course" placeholder="Diploma in Mechanical Engineering" maxLength={80} {...bind('title')} />}
        <Input label="Institution" placeholder="Enter school or college name" maxLength={150} {...bind('institution')} />
        <Input label="Board/University" placeholder="Enter board or university" maxLength={150} {...bind('board')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Program/Degree" placeholder="Enter class or degree" maxLength={60} {...bind('program')} />
          <Input label="Branch/Specialization" placeholder="Enter branch, or NA" hint="NA if there was none" maxLength={100} {...bind('branch')} />
          <NumberInput label="First year" placeholder="Enter year, such as 2021" step="1" {...bind('startYear')} />
          <NumberInput label="Last year" placeholder="Enter year, such as 2023" step="1" {...bind('endYear')} />
          <Select label="Education Type" options={['Full Time', 'Part Time', 'Distance']} {...bind('educationType')} />
          <Select label="Score given in" options={['Marks', 'Percentage', 'CGPA']} {...bind('scoreType')} />
          {form.scoreType !== 'Percentage' && <NumberInput label={byMarks ? 'Marks you got' : 'CGPA you got'} placeholder={byMarks ? 'Enter marks, such as 450' : 'Enter CGPA, such as 9.5'} {...bind('obtained')} />}
          {form.scoreType !== 'Percentage' && <NumberInput label={byMarks ? 'Maximum marks' : 'Maximum CGPA'} placeholder={byMarks ? 'Enter maximum, such as 500' : 'Enter maximum, such as 10'} hint={byMarks ? 'The percentage is worked out from these' : undefined} {...bind('total')} />}
          {!byMarks && <NumberInput label="Percentage" placeholder="Enter percentage, such as 90" hint={form.scoreType === 'CGPA' ? 'As your board converts it' : undefined} {...bind('percentage')} />}
        </div>
        <FormError>{error}</FormError>
        <FormActions onCancel={onClose} submitLabel="Save" loading={busy} />
      </form>
    </Modal>
  );
}

export function PreviousEducations({ marks, files, onChanged }) {
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  return (
    <section className="panel min-w-0 p-5 sm:p-6" aria-labelledby="educations-title">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <h2 id="educations-title" className="text-lg font-bold">Previous Educations</h2>
        <Button icon={Plus} onClick={() => setEditing({ level: 'other' })}>Add New Education</Button>
      </div>
      <div className="space-y-12">
        {listOf(marks).map((e) => {
          const fixed = FIXED[e.level];
          const percent = fixed && marks[fixed.percent];
          return (
            <EducationEntry
              key={fixed ? e.level : e._id} title={titleOf(e)} years={e.startYear && e.endYear && `${e.startYear} - ${e.endYear}`} verified={Boolean(marks.verifiedAt)}
              scores={fixed && (e.percentage ?? null) === null ? (percent === null ? [] : [[percent, '%']]) : scoresOf(e)}
              details={[['Institution', e.institution], ['Board/University', e.board], ['Program/Degree', e.program ?? fixed?.program], ['Branch/Specialization', e.branch], ['Education Type', e.educationType]]}
              onEdit={() => setEditing(e.isEmpty && percent !== null ? { ...e, scoreType: 'Percentage', percentage: percent } : e)} actions={!fixed && <IconButton label={`Remove ${titleOf(e)}`} icon={Trash2} onClick={() => setRemoving(e)} />}
            >
              <Marksheet
                name={titleOf(e)} clears={fixed && 'The marks and details of this class are cleared too.'} fill={fixed && ((file, isThere) => fillFrom(file, e, isThere))} unread={fixed && e.isEmpty && percent === null} required={Boolean(fixed)} onChanged={onChanged}
                files={files.filter((f) => (fixed ? f.kind === e.level : f.educationId === e._id))} params={fixed ? { kind: e.level } : { kind: 'education', educationId: e._id }}
              />
            </EducationEntry>
          );
        })}
      </div>
      {editing && <EducationDialog entry={editing} onClose={() => setEditing(null)} onSaved={onChanged} />}
      {removing && (
        <ConfirmDialog title={`Remove ${titleOf(removing)}?`} confirmLabel="Remove education" onClose={() => setRemoving(null)} onConfirm={async () => { await api.delete(`/marks/mine/educations/${removing._id}`); toast.success('Education removed'); onChanged(); }}>
          Its marksheet is removed too.
        </ConfirmDialog>
      )}
    </section>
  );
}

function GapDialog({ gap, onClose, onSaved }) {
  const [form, setForm] = useState({ startYear: String(gap.startYear ?? ''), endYear: String(gap.endYear ?? ''), reason: gap.reason ?? '' });
  const { error, setError, busy, save } = useSave(onSaved, onClose);
  const bind = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) });
  const submit = (e) => {
    e.preventDefault();
    const problem = yearsProblem(form.startYear, form.endYear) || (form.reason.trim() ? '' : 'Enter the reason for the gap.');
    if (problem) return setError(problem);
    return save('/marks/mine/gaps', { _id: gap._id, startYear: Number(form.startYear), endYear: Number(form.endYear), reason: form.reason }, 'Education gap saved');
  };
  return (
    <Modal title={gap._id ? 'Edit education gap' : 'Add New Education Gap'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2"><NumberInput label="From year" placeholder="Enter year, such as 2021" step="1" {...bind('startYear')} /><NumberInput label="To year" placeholder="Enter year, such as 2022" step="1" {...bind('endYear')} /></div>
        <Input label="Reason" placeholder="Preparing for an entrance exam" maxLength={300} {...bind('reason')} />
        <FormError>{error}</FormError>
        <FormActions onCancel={onClose} submitLabel="Save" loading={busy} />
      </form>
    </Modal>
  );
}

export function EducationGaps({ gaps, onChanged }) {
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  return (
    <section className="panel min-w-0 p-5 sm:p-6" aria-labelledby="gaps-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="gaps-title" className="text-lg font-bold">Education Gaps</h2>
        <Button icon={Plus} onClick={() => setEditing({})}>Add New Education Gap</Button>
      </div>
      {gaps.length ? (
        <ul className="divide-y divide-line">
          {gaps.map((g) => (
            <li key={g._id} className="flex items-center gap-4 py-3">
              <span className="min-w-0 flex-1"><span className="block font-semibold">{g.startYear} - {g.endYear}</span><span className="block break-words text-ink-2">{g.reason}</span></span>
              <span className="flex"><IconButton label={`Edit the gap from ${g.startYear}`} icon={Pencil} onClick={() => setEditing(g)} /><IconButton label={`Remove the gap from ${g.startYear}`} icon={Trash2} onClick={() => setRemoving(g)} /></span>
            </li>
          ))}
        </ul>
      ) : <p className="max-w-2xl text-ink-2">If you have taken one or more years off from study during any period, please specify here. Click on Add to specify a gap in education.</p>}
      {editing && <GapDialog gap={editing} onClose={() => setEditing(null)} onSaved={onChanged} />}
      {removing && <ConfirmDialog title="Remove this gap?" confirmLabel="Remove gap" onClose={() => setRemoving(null)} onConfirm={async () => { await api.delete(`/marks/mine/gaps/${removing._id}`); toast.success('Education gap removed'); onChanged(); }}>{`${removing.startYear} - ${removing.endYear}: ${removing.reason}`}</ConfirmDialog>}
    </section>
  );
}
