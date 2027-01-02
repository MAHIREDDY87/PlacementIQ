import { zodResolver } from '@hookform/resolvers/zod';
import { Megaphone, Pencil, Pin, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button, IconButton } from '../components/common/Button.jsx';
import { Pagination } from '../components/common/DataTable.jsx';
import { CheckboxGroup, FormError, Input, Textarea } from '../components/common/Field.jsx';
import { ConfirmDialog, FormActions, Modal } from '../components/common/Modal.jsx';
import { PageHeader } from '../components/common/Page.jsx';
import { RecordPicker } from '../components/common/RecordPicker.jsx';
import { EmptyState, Loadable } from '../components/common/States.jsx';
import { departmentOptions } from '../components/companies/options.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { api, applyServerErrors, errorMessage } from '../services/api.js';
import { branches, dateTime, plural } from '../utils/format.js';
import { joinList, required, yearList } from '../utils/schemas.js';

const schema = z.object({
  title: required('Title', 150), body: required('Message', 5000), departments: z.array(z.string()), graduationYears: yearList, pinned: z.boolean(),
  choices: z.string().transform((v) => [...new Set(v.split('\n').map((s) => s.trim()).filter(Boolean))]).refine((v) => v.length !== 1, 'Add at least two answers').refine((v) => v.length <= 8, 'Use up to 8 answers'),
});

function BulletinForm({ bulletin: b, onClose, onSaved }) {
  const { meta } = useSeason();
  const [error, setError] = useState('');
  const [opening, setOpening] = useState(b?.openingId ?? null);
  const { register, control, handleSubmit, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { title: b?.title ?? '', body: b?.body ?? '', departments: b?.departments ?? [], graduationYears: joinList(b?.graduationYears), pinned: b?.pinned ?? false, choices: (b?.choices ?? []).join('\n') },
  });
  const submit = handleSubmit(async (values) => {
    setError('');
    const body = { ...values, openingId: opening?._id ?? null };
    try {
      if (b) await api.put(`/bulletins/${b._id}`, body);
      else await api.post('/bulletins', body);
      toast.success(b ? 'Message updated' : 'Message posted');
      onSaved();
      onClose();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, Object.keys(schema.shape)));
    }
  });
  return (
    <Modal title={b ? 'Edit message' : 'Post a message'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Input label="Title" placeholder="Enter a title" error={errors.title} {...register('title')} />
        <Textarea label="Message" placeholder="Enter your message" rows={5} error={errors.body} {...register('body')} />
        <Textarea label="Quick Poll answers" placeholder={'Yes\nNo'} optional hint="One on each line, to ask students a question. Nobody sees who chose what." error={errors.choices} {...register('choices')} />
        <Controller name="departments" control={control} render={({ field }) => <CheckboxGroup label="Departments" hint="Leave all unticked for everybody." options={departmentOptions(meta)} value={field.value} onChange={field.onChange} />} />
        <Input label="Graduation years" optional placeholder="2026, 2027" error={errors.graduationYears} {...register('graduationYears')} />
        <RecordPicker label="Only applicants of (optional)" url="/openings" placeholder="Search openings" value={opening} onChange={setOpening} describe={(o) => ({ title: o.originalJobTitle, detail: o.company?.name })} />
        {opening && <Button size="sm" variant="ghost" onClick={() => setOpening(null)}>Send to everybody instead</Button>}
        <label className="flex items-center gap-2.5"><input type="checkbox" className="size-4 accent-brand" {...register('pinned')} />Keep at the top</label>
        <FormError>{error}</FormError>
        <FormActions onCancel={onClose} submitLabel={b ? 'Save changes' : 'Post message'} loading={isSubmitting} />
      </form>
    </Modal>
  );
}

function Poll({ bulletin: b, isAdmin, onAnswered }) {
  const [busy, setBusy] = useState(false);
  const total = b.results?.reduce((n, v) => n + v, 0) ?? 0;
  const answer = async (choice) => {
    setBusy(true);
    try {
      await api.post(`/bulletins/${b._id}/answer`, { choice });
      onAnswered();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  if (!b.results) return <div className="mt-4 flex flex-wrap gap-2">{b.choices.map((c, i) => <Button key={c} size="sm" variant="secondary" disabled={busy} onClick={() => answer(i)}>{c}</Button>)}</div>;
  return (
    <div className="mt-4 max-w-md space-y-2">
      {b.choices.map((c, i) => (
        <div key={c}>
          <div className="flex justify-between gap-3 text-sm"><span className={b.myChoice === i ? 'font-semibold text-brand' : ''}>{c}{b.myChoice === i && ' (your answer)'}</span><span className="tabular-nums">{b.results[i]}</span></div>
          <div aria-hidden className="mt-1 h-2 rounded bg-canvas"><div className="h-full rounded bg-brand" style={{ width: `${total ? (b.results[i] / total) * 100 : 0}%` }} /></div>
        </div>
      ))}
      <p className="text-sm text-ink-3">{plural(total, 'answer')}{isAdmin && '. Names are not shown.'}</p>
    </div>
  );
}

export default function Bulletin() {
  const { isAdmin } = useAuth();
  const [page, setPage] = useState(1);
  const query = useApi('/bulletins', { page });
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  useEffect(() => { api.post('/bulletins/seen').catch(() => {}); }, []);
  return (
    <>
      <PageHeader title="Bulletin" description="Messages and Quick Polls from the placement cell.">
        {isAdmin && <Button icon={Plus} onClick={() => setDialog({ type: 'edit' })}>Post a message</Button>}
      </PageHeader>
      <Loadable query={query}>
        {({ items, pagination }) => (items.length ? (
          <div className="panel max-w-4xl">
            <ul className="divide-y divide-line">
              {items.map((b) => (
                <li key={b._id} className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="flex items-center gap-2 font-bold">{b.pinned && <Pin className="size-4 shrink-0 text-brand" aria-label="Pinned" />}{b.title}</h2>
                      <p className="text-sm text-ink-3">{dateTime(b.createdAt)}{isAdmin && `. For ${b.openingId ? `applicants of ${b.openingId.originalJobTitle}` : branches(b.departments).toLowerCase() === 'all departments' ? 'all departments' : branches(b.departments)}${b.graduationYears.length ? `, ${b.graduationYears.join(', ')}` : ''}`}</p>
                    </div>
                    {isAdmin && <span className="flex"><IconButton label={`Edit ${b.title}`} icon={Pencil} onClick={() => setDialog({ type: 'edit', bulletin: b })} /><IconButton label={`Delete ${b.title}`} icon={Trash2} onClick={() => setDialog({ type: 'delete', bulletin: b })} /></span>}
                  </div>
                  <p className="mt-2 max-w-prose whitespace-pre-line">{b.body}</p>
                  {b.openingId && <Link to={`/openings/${b.openingId._id}`} className="mt-2 inline-block font-semibold text-brand hover:underline">Open {b.openingId.originalJobTitle}</Link>}
                  {b.choices.length > 0 && <Poll bulletin={b} isAdmin={isAdmin} onAnswered={query.reload} />}
                </li>
              ))}
            </ul>
            <Pagination pagination={pagination} noun="message" onPage={setPage} />
          </div>
        ) : <div className="panel"><EmptyState icon={Megaphone} title="No messages yet">{isAdmin ? 'Post a message to reach every student, or only some departments and batches.' : 'Messages from your placement cell appear here.'}</EmptyState></div>)}
      </Loadable>
      {dialog?.type === 'edit' && <BulletinForm bulletin={dialog.bulletin} onClose={close} onSaved={query.reload} />}
      {dialog?.type === 'delete' && <ConfirmDialog title="Delete this message?" confirmLabel="Delete message" onClose={close} onConfirm={async () => { await api.delete(`/bulletins/${dialog.bulletin._id}`); toast.success('Message deleted'); query.reload(); }}>Students will no longer see “{dialog.bulletin.title}”.</ConfirmDialog>}
    </>
  );
}
