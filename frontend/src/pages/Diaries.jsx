import { zodResolver } from '@hookform/resolvers/zod';
import { BookOpen, PenLine, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button, IconButton } from '../components/common/Button.jsx';
import { Pagination } from '../components/common/DataTable.jsx';
import { FilterSelect, FormError, Input, SearchInput, Select, Textarea } from '../components/common/Field.jsx';
import { ConfirmDialog, FormActions, Modal } from '../components/common/Modal.jsx';
import { FilterBar, PageHeader, Panel } from '../components/common/Page.jsx';
import { EmptyState, Loadable } from '../components/common/States.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { useFilters } from '../hooks/useFilters.js';
import { api, applyServerErrors, errorMessage } from '../services/api.js';
import { shortDepartment } from '../utils/format.js';
import { optionalText, required } from '../utils/schemas.js';

const schema = z.object({
  companyName: required('Company', 120), jobTitle: optionalText, placementYear: z.string().trim().regex(/^\d{4}-\d{2}$/, 'Use a format like 2025-26'), difficulty: z.string(),
  rounds: z.string().trim().min(30, 'Describe the rounds in a little more detail (30 characters or more)').max(5000), tips: optionalText, anonymous: z.boolean(),
});

function DiaryForm({ onClose, onSaved }) {
  const { meta, placementYear } = useSeason();
  const [error, setError] = useState('');
  const { register, control, handleSubmit, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema), defaultValues: { companyName: '', jobTitle: '', placementYear, difficulty: 'Moderate', rounds: '', tips: '', anonymous: true },
  });
  const submit = handleSubmit(async (values) => {
    setError('');
    try {
      await api.post('/diaries', values);
      toast.success('Sent. It appears once the placement cell approves it.');
      onSaved();
      onClose();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, Object.keys(schema.shape)));
    }
  });
  return (
    <Modal title="Write a diary" description="Tell the next batch how the rounds went." onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Input label="Company" placeholder="Enter company name" error={errors.companyName} {...register('companyName')} />
        <Input label="Job title" placeholder="Enter job title" optional error={errors.jobTitle} {...register('jobTitle')} />
        <Input label="Season" placeholder="2025-26" error={errors.placementYear} {...register('placementYear')} />
        <Controller name="difficulty" control={control} render={({ field }) => <Select label="Difficulty" options={meta?.difficulties ?? ['Easy', 'Moderate', 'Hard']} {...field} />} />
        <Textarea label="What happened in each round?" placeholder="Enter the rounds, questions and how long they took" rows={6} wrapperClass="sm:col-span-2" error={errors.rounds} {...register('rounds')} />
        <Textarea label="Advice for others" placeholder="Enter tips for students who apply next" optional wrapperClass="sm:col-span-2" error={errors.tips} {...register('tips')} />
        <label className="flex items-start gap-2.5 sm:col-span-2"><input type="checkbox" className="mt-1 size-4 accent-brand" {...register('anonymous')} /><span>Hide my name from other students<span className="block text-sm text-ink-3">The placement cell can still see it. Do not share questions a company asked you to keep private.</span></span></label>
        <div className="space-y-3 sm:col-span-2"><FormError>{error}</FormError><FormActions onCancel={onClose} submitLabel="Send for approval" loading={isSubmitting} /></div>
      </form>
    </Modal>
  );
}

export default function Diaries() {
  const { isAdmin } = useAuth();
  const [filters, setFilters] = useFilters({ search: '', view: '', page: 1 });
  const { view, ...rest } = filters;
  const query = useApi('/diaries', { ...rest, ...(view === 'mine' ? { mine: true } : { status: view }) });
  const [dialog, setDialog] = useState(null);
  const review = async (diary, status) => {
    try {
      await api.put(`/diaries/${diary._id}/review`, { status });
      toast.success(`Diary ${status.toLowerCase()}`);
      query.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  return (
    <>
      <PageHeader title="Round Diaries" description="How company rounds really went, from students who sat them.">
        {!isAdmin && <Button icon={PenLine} onClick={() => setDialog({ type: 'write' })}>Write a diary</Button>}
      </PageHeader>
      <FilterBar>
        <SearchInput placeholder="Search companies or job titles" value={filters.search} onChange={(search) => setFilters({ search })} />
        <FilterSelect label="Show" all="Approved diaries" options={isAdmin ? [{ value: 'Pending', label: 'Waiting for review' }, { value: 'Rejected', label: 'Rejected' }] : [{ value: 'mine', label: 'Written by me' }]} value={view} onChange={(v) => setFilters({ view: v })} />
      </FilterBar>
      <Loadable query={query}>
        {({ items, pagination }) => (items.length ? (
          <div className="space-y-4">
            {items.map((d) => (
              <Panel key={d._id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-bold">{d.companyName}{d.jobTitle && `, ${d.jobTitle}`}</h2>
                    <p className="text-sm text-ink-3">{d.placementYear}. {d.difficulty}. By {d.author ?? 'a student'}{d.department && `, ${shortDepartment(d.department)}`}{isAdmin && d.anonymous && ' (name hidden from students)'}</p>
                  </div>
                  <span className="flex items-center gap-2">
                    {(d.own || (isAdmin && d.status !== 'Approved')) && <StatusBadge status={d.status} />}
                    {isAdmin && d.status !== 'Approved' && <Button size="sm" onClick={() => review(d, 'Approved')}>Approve</Button>}
                    {isAdmin && d.status !== 'Rejected' && <Button size="sm" variant="secondary" onClick={() => review(d, 'Rejected')}>{d.status === 'Approved' ? 'Hide' : 'Reject'}</Button>}
                    {(d.own || isAdmin) && <IconButton label={`Delete the diary about ${d.companyName}`} icon={Trash2} onClick={() => setDialog({ type: 'delete', diary: d })} />}
                  </span>
                </div>
                <p className="mt-3 max-w-prose whitespace-pre-line">{d.rounds}</p>
                {d.tips && <><h3 className="mt-4 font-semibold">Advice</h3><p className="max-w-prose whitespace-pre-line text-ink-2">{d.tips}</p></>}
              </Panel>
            ))}
            <div className="panel"><Pagination pagination={pagination} noun="diary" onPage={(page) => setFilters({ page })} /></div>
          </div>
        ) : <div className="panel"><EmptyState icon={BookOpen} title={filters.search ? 'No diaries match' : view ? 'Nothing here' : 'No diaries yet'}>{isAdmin ? 'Students write diaries, and you approve them before others can read them.' : 'Been through a company’s rounds? Write the first one.'}</EmptyState></div>)}
      </Loadable>
      {dialog?.type === 'write' && <DiaryForm onClose={() => setDialog(null)} onSaved={query.reload} />}
      {dialog?.type === 'delete' && <ConfirmDialog title="Delete this diary?" confirmLabel="Delete diary" onClose={() => setDialog(null)} onConfirm={async () => { await api.delete(`/diaries/${dialog.diary._id}`); toast.success('Diary deleted'); query.reload(); }}>The diary about {dialog.diary.companyName} will be removed for everybody.</ConfirmDialog>}
    </>
  );
}
