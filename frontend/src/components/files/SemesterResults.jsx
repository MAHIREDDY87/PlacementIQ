import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext.jsx';
import { api, errorMessage } from '../../services/api.js';
import { estimateSemester, MAX_SEMESTERS } from '../../utils/gradesheet.js';
import { Button } from '../common/Button.jsx';
import { FormError, Select } from '../common/Field.jsx';
import { Panel } from '../common/Page.jsx';
import { RequiredMark } from './FileSection.jsx';

const SEMESTERS = Array.from({ length: MAX_SEMESTERS }, (_, i) => ({ value: String(i + 1), label: `Semester ${i + 1}` }));
const valid = (v) => v.trim() !== '' && Number(v) >= 0 && Number(v) <= 10;

/** SGPA and CGPA of every finished semester. Read from the grade sheet where possible, then checked and saved by the student. */
export function SemesterResults({ marks, files, onSaved }) {
  const { user } = useAuth();
  const [current, setCurrent] = useState(String(marks.currentSemester ?? estimateSemester(user.graduationYear) ?? ''));
  // Every row is kept, so changing the semester never loses a number.
  const [rows, setRows] = useState(() => SEMESTERS.map((_, i) => ({ sgpa: String(marks.semesters[i]?.sgpa ?? ''), cgpa: String(marks.semesters[i]?.cgpa ?? '') })));
  const [reading, setReading] = useState(false);
  const [found, setFound] = useState(null);
  const [changed, setChanged] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const seen = useRef(marks.semesters.length ? files.map((f) => f._id) : []);
  const count = Math.max(0, Number(current) - 1);
  const shown = rows.slice(0, count);

  const read = useCallback(async (list) => {
    setReading(true);
    try {
      const { readGradesheet } = await import('../../utils/readGradesheet.js');
      const results = (await Promise.all(list.map(async (f) => readGradesheet((await api.get(`/documents/${f._id}/download`, { responseType: 'arraybuffer' })).data, f.contentType)))).flat();
      setRows((old) => old.map((row, i) => results.filter((r) => r.semester === i + 1).reduce((next, r) => ({ sgpa: r.sgpa === null ? next.sgpa : String(r.sgpa), cgpa: r.cgpa === null ? next.cgpa : String(r.cgpa) }), row)));
      setFound(new Set(results.map((r) => r.semester)).size);
      if (results.length) setChanged(true);
    } catch {
      setFound(0);
    } finally {
      setReading(false);
    }
  }, []);

  // A newly uploaded grade sheet is read once.
  useEffect(() => {
    const fresh = files.filter((f) => !seen.current.includes(f._id));
    seen.current = files.map((f) => f._id);
    if (fresh.length) read(fresh);
  }, [files, read]);

  const edit = (i, key) => (e) => {
    const { value } = e.target;
    setRows((old) => old.map((row, n) => (n === i ? { ...row, [key]: value } : row)));
    setChanged(true);
  };
  const submit = async (e) => {
    e.preventDefault();
    setChecked(true);
    setError('');
    if (!current) return setError('Choose the semester you are in now.');
    if (!shown.every((r) => valid(r.sgpa) && valid(r.cgpa))) return setError(`Fill in the SGPA and CGPA of every semester up to semester ${count}, from 0 to 10.`);
    setBusy(true);
    try {
      await api.put('/marks/mine/semesters', { currentSemester: Number(current), semesters: shown.map((r) => ({ sgpa: Number(r.sgpa), cgpa: Number(r.cgpa) })) });
      toast.success('Semester results saved');
      setChanged(false);
      onSaved();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  return (
    <Panel title={<>Semester results<RequiredMark /></>} description="From your first semester to the last one you finished.">
      <form onSubmit={submit} noValidate className="max-w-xl space-y-4">
        <Select label="Which semester are you in now?" wrapperClass="max-w-60" placeholder="Choose a semester" options={SEMESTERS} value={current} onChange={(e) => { setCurrent(e.target.value); setChanged(true); setError(''); }} />
        <p role="status" className="text-sm text-ink-2">
          {reading ? 'Reading your grade sheet…' : found ? `Read ${found} ${found === 1 ? 'semester' : 'semesters'} from your grade sheet. Check every number, then save.` : found === 0 ? 'The results could not be read from this file. Type them from your grade sheet.' : ''}
        </p>
        {count > 0 && (
          <div className="overflow-hidden rounded-lg border border-line-strong">
            <table className="w-full text-left">
              <caption className="sr-only">Semester results</caption>
              <thead><tr className="border-b border-line-strong bg-canvas">{['Semester', 'SGPA', 'CGPA'].map((h) => <th key={h} scope="col" className="px-4 py-2.5 font-semibold">{h}</th>)}</tr></thead>
              <tbody>
                {shown.map((row, i) => (
                  <tr key={SEMESTERS[i].value} className="border-b border-line last:border-0">
                    <th scope="row" className="w-1/3 px-4 py-2 font-semibold">{i + 1}</th>
                    {['sgpa', 'cgpa'].map((key) => (
                      <td key={key} className="px-4 py-2">
                        <input type="number" step="any" min="0" max="10" inputMode="decimal" className="control w-full max-w-28" aria-label={`Semester ${i + 1} ${key.toUpperCase()}`} aria-invalid={(checked && !valid(row[key])) || undefined} value={row[key]} onChange={edit(i, key)} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {current === '1' && <p className="text-ink-2">You have no finished semester yet, so there is nothing to fill in.</p>}
        <FormError>{error}</FormError>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={busy} disabled={reading}>Save semester results</Button>
          <Button variant="secondary" loading={reading} onClick={() => read(files)}>Read grade sheet again</Button>
          {changed && !busy && <span className="text-sm text-warn">Not saved yet</span>}
        </div>
      </form>
    </Panel>
  );
}
