import { BadgeCheck, Download, FileText, GraduationCap, Pencil, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { api, downloadFrom, errorMessage } from '../../services/api.js';
import { ACCEPT, fileProblem, uploadDocument } from '../../utils/files.js';
import { Button, IconButton } from '../common/Button.jsx';
import { ConfirmDialog } from '../common/Modal.jsx';

export const RequiredMark = () => <><span aria-hidden className="ml-1 text-bad">*</span><span className="sr-only"> (compulsory)</span></>;

export const downloadDocument = async (file) => {
  try {
    await downloadFrom(`/documents/${file._id}/download`, {}, file.fileName);
  } catch (error) {
    toast.error(errorMessage(error));
  }
};

const createdAt = (v) => {
  const d = new Date(v);
  return `${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} ${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`;
};

/** One course, class or degree: its name and years, the score in green, and the details below. */
export function EducationEntry({ title, years, verified, scores = [], details, onEdit, actions, children }) {
  return (
    <article className="flex gap-4" aria-label={title}>
      <GraduationCap className="mt-1 hidden size-9 shrink-0 sm:block" strokeWidth={1.75} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-line-strong pb-4">
          <div className="min-w-52 flex-1">
            <h3 className="text-lg font-semibold break-words">{title}{verified && <BadgeCheck className="ml-2 inline size-5 fill-good text-white" role="img" aria-label="Checked by the placement cell" />}</h3>
            {years && <p className="mt-1 text-ink-2">{years}</p>}
          </div>
          {scores.length > 0 && <p className="flex gap-8 text-good">{scores.map(([value, unit]) => <span key={unit}><span className="text-3xl">{value}</span> <span className="text-sm">{unit}</span></span>)}</p>}
          <span className="flex items-center gap-1"><Button variant="secondary" icon={Pencil} onClick={onEdit} aria-label={`Edit Info of ${title}`}>Edit Info</Button>{actions}</span>
        </div>
        <dl className="mt-6 space-y-3">
          {details.map(([label, value]) => (
            <div key={label} className="grid gap-x-4 sm:grid-cols-[13rem_1fr]"><dt className="text-ink-3">{label} :</dt><dd className="break-words">{value || <span className="text-ink-3">Not filled in</span>}</dd></div>
          ))}
        </dl>
        {children}
      </div>
    </article>
  );
}

export const EntryHeading = ({ children, required }) => <h4 className="mt-7 mb-3 text-sm font-medium tracking-wider text-ink-2 uppercase">{children}{required && <RequiredMark />}</h4>;

/** The uploaded marksheet with download, replace and delete, or a button to upload it. `params` say what it belongs to, `clears` which marks go when it is deleted, and
 * `fill` puts in what a new file says and returns a note about it. `unread` also reads one uploaded before. */
export function Marksheet({ files, params, name, clears, required, fill, unread, onChanged }) {
  const input = useRef(null);
  const replaced = useRef(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [note, setNote] = useState('');
  const seen = useRef(unread ? [] : files.map((f) => f._id));
  const latest = useRef(null);
  latest.current = { files, fill, onChanged };
  useEffect(() => {
    const fresh = files.find((f) => !seen.current.includes(f._id));
    seen.current = files.map((f) => f._id);
    if (!fresh || !latest.current.fill) return;
    setNote('Reading your marksheet… This can take half a minute.');
    // A file deleted or replaced while it was being read no longer counts.
    const isThere = () => latest.current.files.some((f) => f._id === fresh._id);
    latest.current.fill(fresh, isThere).then((message) => {
      if (!isThere()) return;
      setNote(message);
      latest.current.onChanged();
    }, (error) => setNote(errorMessage(error)));
  }, [files.map((f) => f._id).join()]);
  const pick = (file) => { replaced.current = file; input.current.click(); };
  const send = async (file) => {
    const wrong = fileProblem(file);
    if (wrong) return toast.error(wrong);
    setBusy(true);
    try {
      await uploadDocument(file, params);
      // Only a combined grade sheet stays beside the new one. The API replaces the others itself.
      if (replaced.current && params.kind === 'btech') await api.delete(`/documents/${replaced.current._id}`);
      toast.success(`${file.name} uploaded`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
    setBusy(false);
    onChanged();
    return undefined;
  };
  return (
    <>
      <EntryHeading required={required}>Marksheet</EntryHeading>
      <ul className="space-y-3">
        {files.map((f) => (
          <li key={f._id} className="flex max-w-md items-center gap-3 rounded-lg border border-line-strong px-4 py-3.5">
            <span className="relative shrink-0"><FileText className="size-9 text-ink-3" strokeWidth={1.5} aria-hidden /><span className={`absolute bottom-0.5 -left-1 rounded-sm px-1 text-[0.625rem] leading-4 font-bold text-white ${f.contentType === 'application/pdf' ? 'bg-bad' : 'bg-brand'}`}>{f.contentType === 'application/pdf' ? 'PDF' : 'DOC'}</span></span>
            <span className="min-w-0 flex-1"><span className="block truncate" title={f.fileName}>{f.fileName}</span><span className="block text-sm text-ink-3">Created at {createdAt(f.createdAt)}</span></span>
            <span className="flex shrink-0">
              <IconButton label={`Download ${name} marksheet`} icon={Download} onClick={() => downloadDocument(f)} />
              <IconButton label={`Replace ${name} marksheet`} icon={RefreshCw} disabled={busy} onClick={() => pick(f)} />
              <IconButton label={files.length > 1 ? `Delete ${f.fileName}` : `Delete ${name} marksheet`} icon={Trash2} disabled={busy} onClick={() => setDeleting(f)} />
            </span>
          </li>
        ))}
      </ul>
      {!files.length && <><Button variant="secondary" icon={Upload} loading={busy} aria-label={`Upload ${name} marksheet`} onClick={() => pick(null)}>Upload marksheet</Button><p className="mt-2 text-sm text-ink-3">PDF or Word, up to 5 MB.</p></>}
      <p role="status" className={note ? 'mt-3 text-sm text-ink-2' : ''}>{note}</p>
      <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-label={`File for ${name} marksheet`} onChange={(e) => { const [file] = e.target.files; e.target.value = ''; if (file) send(file); }} />
      {deleting && (
        <ConfirmDialog title={`Delete the ${name} marksheet?`} confirmLabel="Delete file" onClose={() => setDeleting(null)} onConfirm={async () => { await api.delete(`/documents/${deleting._id}`); toast.success('Marksheet deleted'); setNote(''); onChanged(); }}>
          {deleting.fileName} will be deleted. {clears || 'The marks you filled in stay.'} Your placement cell will need to check your marks again.{required && files.length === 1 && ' You need a marksheet here before you can apply to a company.'}
        </ConfirmDialog>
      )}
    </>
  );
}
