import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Check, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button, IconButton } from '../../components/common/Button.jsx';
import { FormError, Input, NumberInput, Select } from '../../components/common/Field.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import { Panel } from '../../components/common/Page.jsx';
import { EmptyState, ErrorState, Skeleton } from '../../components/common/States.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { departmentOptions } from '../../components/companies/options.js';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { api, applyServerErrors, errorMessage } from '../../services/api.js';
import { dateInput } from '../../utils/format.js';
import { optionalCount, optionalMoney, requiredCount } from '../../utils/schemas.js';

const schema = z.object({
  totalRegistered: optionalCount,
  totalParticipated: optionalCount,
  totalSelected: optionalCount,
  highestPackage: optionalMoney,
  averagePackage: optionalMoney,
  recruitmentCompletedAt: z.string(),
  roleResults: z.array(z.object({ roleId: z.string(), selectedCount: requiredCount, package: optionalMoney, highestPackage: optionalMoney, averagePackage: optionalMoney })),
  departmentResults: z.array(z.object({ department: z.string().min(1, 'Choose a department'), selectedCount: requiredCount })),
  correctionReason: z.string().trim(),
});

function Steps({ current }) {
  const steps = ['Results pending', 'Enter results', 'Verify', 'Publish'];
  return (
    <ol className="flex flex-wrap gap-x-6 gap-y-2">
      {steps.map((label, i) => {
        const done = i < current;
        return (
          <li key={label} aria-current={i === current ? 'step' : undefined} className={`flex items-center gap-2 text-sm font-semibold ${i <= current ? 'text-ink' : 'text-ink-3'}`}>
            <span className={`grid size-6 place-items-center rounded-full ${done ? 'bg-good text-white' : i === current ? 'bg-brand text-white' : 'bg-line text-ink-2'}`}>{done ? <Check className="size-3.5" aria-label="Done" /> : i + 1}</span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}

export default function ResultEditor() {
  const { companyId } = useParams();
  const company = useApi(`/companies/${companyId}`);
  const result = useApi(`/placement-results/${companyId}`);
  usePageTitle(company.data ? `${company.data.name} results` : 'Results');
  const none = result.status === 404;
  const error = company.error || (!none && result.error);
  const reload = () => { company.reload(); result.reload(); };

  if (error) return <div className="panel"><ErrorState message={error} onRetry={reload} /></div>;
  if (!company.data || (!result.data && !none)) return <Skeleton className="h-96" />;
  const status = result.data?.status;
  const entry = company.data.recruitmentStatus;
  const step = status === 'Published' ? 4 : status === 'Verified' ? 3 : status === 'Draft' ? 2 : entry === 'Results Pending' ? 1 : 0;

  return (
    <div className="space-y-5">
      <Link to="/admin/results" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink"><ArrowLeft className="size-4" aria-hidden />Results</Link>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{company.data.name} results, {company.data.placementYear}</h1>
        {status && <StatusBadge status={status} />}
      </header>
      <div className="panel px-5 py-4"><Steps current={step} /></div>
      {step === 0 ? <NotReady company={company.data} onReady={reload} />
        : !company.data.associations.length ? <div className="panel"><EmptyState title="This company has no job roles" action={<Button to={`/companies/${companyId}`}>Open the company page</Button>}>Add the roles it offered first, then enter how many students were selected for each.</EmptyState></div>
          // The key rebuilds the form from saved values whenever the record changes.
          : <Editor key={result.data?.updatedAt ?? 'new'} company={company.data} result={result.data} onChanged={reload} />}
    </div>
  );
}

function NotReady({ company, onReady }) {
  const [busy, setBusy] = useState(false);
  const move = async () => {
    setBusy(true);
    try {
      await api.put(`/recruitment/${company._id}/status`, { recruitmentStatus: 'Results Pending' });
      toast.success('Status set to Results Pending');
      onReady();
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };
  return (
    <div className="panel">
      <EmptyState title={`This drive is ${company.recruitmentStatus}`} action={<Button loading={busy} onClick={move}>Set to Results Pending</Button>}>
        If recruitment has finished, move the drive to Results Pending. You can then enter the final numbers.
      </EmptyState>
    </div>
  );
}

function Editor({ company, result, onChanged }) {
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const published = result?.status === 'Published';
  const saved = new Map((result?.roleResults ?? []).map((r) => [r.roleId?._id, r]));
  const roles = [...new Map(company.associations.map((a) => [a.roleId._id, { id: a.roleId._id, name: a.roleId.roleName, package: a.package }])).values()];
  const { meta } = useSeason();
  const { register, control, handleSubmit, watch, setError: setFieldError, formState: { errors, isSubmitting, isDirty } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      totalRegistered: (result ? result.totalRegistered : company.registeredCount) ?? '',
      totalParticipated: (result ? result.totalParticipated : company.participatedCount) ?? '',
      totalSelected: result?.totalSelected ?? '',
      highestPackage: result?.highestPackage ?? '',
      averagePackage: result?.averagePackage ?? '',
      recruitmentCompletedAt: dateInput(result?.recruitmentCompletedAt),
      roleResults: roles.map((r) => {
        const s = saved.get(r.id);
        return { roleId: r.id, selectedCount: s?.selectedCount ?? (result ? 0 : ''), package: (s ? s.package : r.package) ?? '', highestPackage: s?.highestPackage ?? '', averagePackage: s?.averagePackage ?? '' };
      }),
      departmentResults: (result?.departmentResults ?? []).map(({ department, selectedCount }) => ({ department, selectedCount })),
      correctionReason: '',
    },
  });
  const { fields: departments, append, remove } = useFieldArray({ control, name: 'departmentResults' });
  const departmentSum = watch('departmentResults').reduce((n, d) => n + (Number(d.selectedCount) || 0), 0);
  const sum = watch('roleResults').reduce((n, r) => n + (Number(r.selectedCount) || 0), 0);
  const total = watch('totalSelected');
  const mismatch = total !== '' && Number(total) !== sum;

  const save = handleSubmit(async ({ correctionReason, ...values }) => {
    setError('');
    if (published && !correctionReason) {
      setFieldError('correctionReason', { message: 'Say why the published results are changing' }, { shouldFocus: true });
      return;
    }
    try {
      if (result) await api.put(`/placement-results/${result._id}`, published ? { ...values, correctionReason } : values);
      else await api.post('/placement-results', { ...values, companyId: company._id });
      toast.success(published ? 'Correction published' : 'Draft saved');
      onChanged();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, Object.keys(schema.shape)));
    }
  });
  const verify = async () => {
    setBusy(true);
    setError('');
    try {
      await api.put(`/placement-results/${result._id}/verify`);
      toast.success('Results verified');
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="space-y-5">
      <Panel title="Students">
        <div className="grid gap-4 sm:grid-cols-4">
          <NumberInput label="Registered" placeholder="Enter number" step="1" error={errors.totalRegistered} {...register('totalRegistered')} />
          <NumberInput label="Participated" placeholder="Enter number" step="1" error={errors.totalParticipated} {...register('totalParticipated')} />
          <NumberInput label="Selected" placeholder="Enter number" step="1" error={errors.totalSelected} {...register('totalSelected')} />
          <Input label="Recruitment completed on" type="date" error={errors.recruitmentCompletedAt} {...register('recruitmentCompletedAt')} />
        </div>
      </Panel>
      <Panel title="Selections by role" description="Leave salary fields empty when the company has not shared them.">
        <div className="space-y-4">
          {roles.map((role, i) => {
            const field = (name) => ({ 'aria-label': `${role.name}: ${name}`, error: errors.roleResults?.[i]?.[name], ...register(`roleResults.${i}.${name}`) });
            return (
              <div key={role.id} className="grid gap-4 border-t border-line pt-4 first:border-0 first:pt-0 sm:grid-cols-[1.4fr_repeat(4,1fr)]">
                <p className="self-center font-semibold">{role.name}</p>
                <NumberInput label="Selected" placeholder="Enter number" step="1" {...field('selectedCount')} />
                <NumberInput label="Package (LPA)" placeholder="Enter LPA" {...field('package')} />
                <NumberInput label="Highest (LPA)" placeholder="Enter LPA" {...field('highestPackage')} />
                <NumberInput label="Average (LPA)" placeholder="Enter LPA" {...field('averagePackage')} />
              </div>
            );
          })}
        </div>
        <p className={`mt-4 text-sm font-medium ${mismatch ? 'text-warn' : 'text-ink-2'}`}>Role-wise selections add up to {sum}.{mismatch && ` Total selected is ${total}, and the two must match before you can verify.`}</p>
      </Panel>
      <Panel title="Selections by department" description="Optional. Fill this in when students’ offers are not recorded one by one, such as for past seasons.">
        <div className="space-y-3">
          {departments.map((field, i) => (
            <div key={field.id} className="grid items-start gap-3 sm:grid-cols-[1fr_8rem_auto]">
              <Controller name={`departmentResults.${i}.department`} control={control} render={({ field: f }) => <Select label="Department" placeholder="Choose" options={departmentOptions(meta)} error={errors.departmentResults?.[i]?.department} {...f} />} />
              <NumberInput label="Selected" placeholder="Enter number" step="1" error={errors.departmentResults?.[i]?.selectedCount} {...register(`departmentResults.${i}.selectedCount`)} />
              <IconButton label={`Remove department ${i + 1}`} icon={Trash2} className="sm:mt-6.5" onClick={() => remove(i)} />
            </div>
          ))}
          <Button variant="secondary" size="sm" icon={Plus} onClick={() => append({ department: '', selectedCount: '' })}>Add department</Button>
          {departments.length > 0 && <p className={`text-sm font-medium ${total !== '' && Number(total) !== departmentSum ? 'text-warn' : 'text-ink-2'}`}>Department-wise selections add up to {departmentSum}.{total !== '' && Number(total) !== departmentSum && ` Total selected is ${total}, and the two must match before you can verify.`}</p>}
        </div>
      </Panel>
      <Panel title="Company salary figures">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberInput label="Highest package (LPA)" placeholder="Enter package, such as 45" optional error={errors.highestPackage} {...register('highestPackage')} />
          <NumberInput label="Average package (LPA)" placeholder="Enter package, such as 12.5" optional error={errors.averagePackage} {...register('averagePackage')} />
        </div>
      </Panel>
      {published && isDirty && <Panel title="Reason for the correction" description="Saved in the audit history with the old and new values."><Input label="Reason" placeholder="Enter the reason for the correction" error={errors.correctionReason} {...register('correctionReason')} /></Panel>}
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant={result && !isDirty ? 'secondary' : 'primary'} loading={isSubmitting} disabled={Boolean(result) && !isDirty}>{published ? 'Publish correction' : 'Save draft'}</Button>
        {result?.status === 'Draft' && <Button loading={busy} disabled={isDirty} onClick={verify}>Verify results</Button>}
        {result?.status === 'Verified' && <Button disabled={isDirty} onClick={() => setDialog('publish')}>Publish results</Button>}
        {published && <Button variant="secondary" onClick={() => setDialog('unpublish')}>Unpublish</Button>}
        <p className="text-sm text-ink-3">
          {isDirty && !published && result && 'Save your changes before continuing.'}
          {!isDirty && result?.status === 'Draft' && 'Check every number against the company’s list, then verify.'}
          {!isDirty && result?.status === 'Verified' && 'Students cannot see these results until you publish them.'}
        </p>
      </div>
      {dialog === 'publish' && (
        <ConfirmDialog title="Publish these results?" variant="primary" confirmLabel="Publish results" onClose={() => setDialog(null)} onConfirm={async () => { await api.put(`/placement-results/${result._id}/publish`); toast.success('Results published'); onChanged(); }}>
          All students will see them, and {company.name} will be marked Completed.
        </ConfirmDialog>
      )}
      {dialog === 'unpublish' && (
        <ConfirmDialog title="Unpublish these results?" confirmLabel="Unpublish" reasonLabel="Reason" onClose={() => setDialog(null)} onConfirm={async (reason) => { await api.put(`/placement-results/${result._id}/unpublish`, { reason }); toast.success('Results unpublished'); onChanged(); }}>
          They become a draft again, disappear from student pages, and {company.name} returns to Results Pending. Student offers are not changed.
        </ConfirmDialog>
      )}
    </form>
  );
}
