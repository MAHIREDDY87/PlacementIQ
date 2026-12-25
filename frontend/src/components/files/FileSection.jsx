import { Download, FileText, Star, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { api, downloadFrom, errorMessage } from '../../services/api.js';
import { date } from '../../utils/format.js';
import { ACCEPT, FILE_LABELS, fileKind, fileProblem, fileSize, uploadDocument } from '../../utils/files.js';
import { Button, IconButton } from '../common/Button.jsx';
import { Input } from '../common/Field.jsx';
import { Menu } from '../common/Menu.jsx';
import { ConfirmDialog } from '../common/Modal.jsx';
import { Panel } from '../common/Page.jsx';

export function DownloadButton({ file, label = 'Download' }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await downloadFrom(`/documents/${file._id}/download`, {}, file.fileName);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return <Button variant="secondary" size="sm" icon={Download} loading={busy} onClick={run} aria-label={`Download ${file.title ?? file.fileName}`}>{label}</Button>;
}

const baseName = (name) => name.replace(/\.[^.]+$/, '');

/** Files with a download button. Primary files can be chosen from a menu when onPrimary is given. */
export function FileList({ files, onRemove, onPrimary, showKind }) {
  return (
    <ul className="divide-y divide-line">
      {files.map((f) => (
        <li key={f._id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0">
          <FileText className="size-5 shrink-0 text-brand" aria-hidden />
          <span className="min-w-0 flex-1 basis-40">
            <span className="block font-semibold break-words">{f.title}{f.isPrimary && <span className="ml-2 inline-block rounded-md bg-brand-soft px-2 py-0.5 text-sm font-semibold text-brand">Primary</span>}</span>
            <span className="block text-sm break-all text-ink-3">{showKind && f.title !== FILE_LABELS[f.kind] && `${FILE_LABELS[f.kind]}, `}{f.title !== baseName(f.fileName) && `${f.fileName}, `}{fileKind(f.contentType)}, {fileSize(f.size)}, {date(f.createdAt)}</span>
          </span>
          <span className="ml-auto flex items-center gap-1"><DownloadButton file={f} />
            {onPrimary ? (
              <Menu
                label={`Options for ${f.title}`}
                items={[
                  { label: f.isPrimary ? 'Primary resume' : 'Set as primary', icon: Star, disabled: f.isPrimary, onSelect: () => onPrimary(f) },
                  { label: 'Delete resume', icon: Trash2, danger: true, onSelect: () => onRemove(f) },
                ]}
              />
            ) : onRemove && <IconButton label={`Remove ${f.title}`} icon={Trash2} onClick={() => onRemove(f)} />}
          </span>
        </li>
      ))}
    </ul>
  );
}

const RequiredMark = () => <><span aria-hidden className="ml-1 text-bad">*</span><span className="sr-only"> (compulsory)</span></>;
export const RequiredNote = () => <p className="mb-5 text-sm text-ink-2"><span className="font-bold text-bad">*</span> Compulsory. You need these before you can apply to a company.</p>;

/** One kind of document: what is there, and a way to add more. `single` kinds are replaced by the next upload. */
export function FileSection({ kind, title, description, files, max, single, required, withPrimary, uploadLabel = 'Upload file', titleLabel, titlePlaceholder, removeNote = 'You can upload it again at any time.', onChanged }) {
  const input = useRef(null);
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const [progress, setProgress] = useState(null);
  const [removing, setRemoving] = useState(null);
  const full = !single && files.length >= max;

  const send = async (file) => {
    const wrong = fileProblem(file);
    setProblem(wrong);
    if (wrong) return;
    setProgress(file.name);
    try {
      await uploadDocument(file, { kind, title: single ? undefined : name.trim() || baseName(file.name).slice(0, 120) });
      toast.success(`${file.name} uploaded`);
      setName('');
      onChanged();
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setProgress(null);
    }
  };
  const makePrimary = async (file) => {
    try {
      await api.put(`/documents/${file._id}/primary`);
      toast.success(`${file.title} is now your primary resume`);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  return (
    <Panel title={required ? <>{title}<RequiredMark /></> : title} description={description}>
      {files.length ? <FileList files={files} onRemove={setRemoving} onPrimary={withPrimary && makePrimary} /> : <p className="mb-4 text-ink-2">Nothing uploaded yet.</p>}
      <div className={files.length ? 'mt-2 border-t border-line pt-4' : ''}>
        {full ? <p className="text-sm text-ink-2">You have {max} files here, the most you can keep. Remove one to add another.</p> : (
          <div
            className="flex flex-wrap items-end gap-3"
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files[0] && !progress) send(e.dataTransfer.files[0]); }}
          >
            {titleLabel && <Input label={titleLabel} optional placeholder={titlePlaceholder} maxLength={120} wrapperClass="min-w-52 flex-1" value={name} onChange={(e) => setName(e.target.value)} />}
            <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-label={`File for ${title}`} onChange={(e) => { const [file] = e.target.files; e.target.value = ''; if (file) send(file); }} />
            <Button icon={Upload} variant={files.length ? 'secondary' : 'primary'} loading={Boolean(progress)} onClick={() => input.current.click()} aria-label={`Upload ${title}`}>{progress ? 'Uploading…' : single && files.length ? 'Replace file' : uploadLabel}</Button>
          </div>
        )}
        <p className="mt-2 text-sm text-ink-3">PDF or Word, up to 5 MB{!single && `. ${files.length} of ${max} used`}.</p>
        {problem && <p role="alert" className="mt-2 text-sm font-medium text-bad">{problem}</p>}
      </div>
      {removing && (
        <ConfirmDialog title={`${withPrimary ? 'Delete' : 'Remove'} ${removing.title}?`} confirmLabel={withPrimary ? 'Delete resume' : 'Remove file'} onClose={() => setRemoving(null)} onConfirm={async () => { await api.delete(`/documents/${removing._id}`); toast.success(withPrimary ? 'Resume deleted' : 'File removed'); onChanged(); }}>
          {removeNote}
        </ConfirmDialog>
      )}
    </Panel>
  );
}
