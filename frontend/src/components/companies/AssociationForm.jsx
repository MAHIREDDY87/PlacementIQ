import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { api, applyServerErrors } from '../../services/api.js';
import { dateInput, dateTimeInput } from '../../utils/format.js';
import {
  commaList, joinList, optionalAmount, optionalCgpa, optionalCount, optionalMoney, optionalPercent, optionalText, optionalUrl, required, yearList,
} from '../../utils/schemas.js';
import { CheckboxGroup, FormError, Input, NumberInput, Select, Textarea } from '../common/Field.jsx';
import { FormActions, Modal } from '../common/Modal.jsx';
import { Repeater } from '../common/Repeater.jsx';
import { departmentOptions, roleOptions, suggestRole } from './options.js';

const schema = z.object({
  originalJobTitle: required('Job title', 150),
  roleId: z.string().min(1, 'Choose the closest role name'),
  jobType: z.string(),
  description: optionalText,
  package: optionalMoney,
  fixedPay: optionalMoney,
  stipend: optionalAmount,
  bond: optionalText,
  vacancies: optionalCount,
  jobLocation: optionalText,
  requiredSkills: commaList,
  eligibleBranches: z.array(z.string()),
  graduationYears: yearList,
  minimumCGPA: optionalCgpa,
  minimumTenth: optionalPercent,
  minimumTwelfth: optionalPercent,
  activeBacklogsAllowed: optionalCount.transform((v) => v ?? 0),
  acceptsApplications: z.boolean(),
  applicationDeadline: z.string(),
  rounds: z.array(z.object({
    _id: z.string().optional(), name: required('Round name', 100), kind: z.string(), startsAt: z.string().transform((v) => (v ? new Date(v).toISOString() : null)),
    venue: optionalText, link: optionalUrl, instructions: optionalText,
  })),
  questions: z.array(z.object({ _id: z.string().optional(), text: required('Question', 300), required: z.boolean() })),
  attachments: z.array(z.object({ label: required('Name', 100), url: optionalUrl.refine(Boolean, 'Enter a link') })),
});

const Part = ({ title, children }) => (
  <section>
    <h3 className="mb-3 font-bold">{title}</h3>
    <div className="grid gap-4 sm:grid-cols-2">{children}</div>
  </section>
);
const at = (errors, path) => path.split('.').reduce((value, k) => value?.[k], errors);

/** One job a company brings to campus: what it is, who can apply, and how it is run. */
export function AssociationForm({ companyId, association, onClose, onSaved }) {
  const { meta } = useSeason();
  const { data: roles } = useApi('/roles', { limit: 100 });
  const [error, setError] = useState('');
  const a = association ?? {};
  const { register, control, handleSubmit, setValue, getValues, watch, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      originalJobTitle: a.originalJobTitle ?? '', roleId: a.roleId?._id ?? '', jobType: a.jobType ?? 'Full time', description: a.description ?? '',
      package: a.package ?? '', fixedPay: a.fixedPay ?? '', stipend: a.stipend ?? '', bond: a.bond ?? '', vacancies: a.vacancies ?? '',
      jobLocation: a.jobLocation ?? '', requiredSkills: joinList(a.requiredSkills), eligibleBranches: a.eligibleBranches ?? [], graduationYears: joinList(a.graduationYears),
      minimumCGPA: a.minimumCGPA ?? '', minimumTenth: a.minimumTenth ?? '', minimumTwelfth: a.minimumTwelfth ?? '', activeBacklogsAllowed: a.activeBacklogsAllowed ?? 0,
      acceptsApplications: a.acceptsApplications ?? false, applicationDeadline: dateInput(a.applicationDeadline),
      rounds: (a.rounds ?? []).map((r) => ({ _id: r._id, name: r.name, kind: r.kind, startsAt: dateTimeInput(r.startsAt), venue: r.venue ?? '', link: r.link ?? '', instructions: r.instructions ?? '' })),
      questions: (a.questions ?? []).map((q) => ({ _id: q._id, text: q.text, required: q.required })),
      attachments: a.attachments ?? [],
    },
  });
  const suggestion = suggestRole(watch('originalJobTitle'), roles?.items);
  const titleField = register('originalJobTitle');

  const submit = handleSubmit(async (values) => {
    setError('');
    try {
      if (association) await api.put(`/company-roles/${association._id}`, values);
      else await api.post('/company-roles', { ...values, companyId });
      toast.success(association ? 'Opening updated' : 'Opening added');
      onSaved();
      onClose();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, Object.keys(schema.shape)));
    }
  }, () => setError('Some boxes need attention. They are marked in red above.'));

  return (
    <Modal title={association ? 'Edit opening' : 'Add an opening'} size="lg" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-7">
        <Part title="The job">
          <Input
            label="Official job title" placeholder="Enter job title" hint="Exactly as the company wrote it" error={errors.originalJobTitle} {...titleField}
            onBlur={(e) => { titleField.onBlur(e); if (suggestion && !getValues('roleId')) setValue('roleId', suggestion._id, { shouldValidate: true }); }}
          />
          <Controller name="roleId" control={control} render={({ field }) => (
            <Select label="Closest role name" placeholder="Choose" options={roleOptions(roles?.items)} error={errors.roleId} hint={suggestion && suggestion._id !== field.value ? `Suggested: ${suggestion.roleName}` : 'Groups similar titles in Role Analytics'} {...field} />
          )} />
          <Controller name="jobType" control={control} render={({ field }) => <Select label="Job type" options={meta?.jobTypes ?? ['Full time']} {...field} />} />
          <Input label="Job location" placeholder="Enter city, or Remote" optional error={errors.jobLocation} {...register('jobLocation')} />
          <Textarea label="Job description" placeholder="Enter what the job involves" optional rows={6} wrapperClass="sm:col-span-2" error={errors.description} {...register('description')} />
          <Input label="Required skills" placeholder="Java, SQL, Communication" optional hint="Separate with commas" error={errors.requiredSkills} {...register('requiredSkills')} />
          <NumberInput label="Number of positions" placeholder="Enter number of positions" optional step="1" error={errors.vacancies} {...register('vacancies')} />
        </Part>
        <Part title="Pay">
          <NumberInput label="Package (LPA)" placeholder="Enter package, such as 12.5" optional error={errors.package} {...register('package')} />
          <NumberInput label="Fixed part (LPA)" placeholder="Enter fixed pay, such as 10" optional error={errors.fixedPay} {...register('fixedPay')} />
          <NumberInput label="Internship stipend (₹ a month)" placeholder="Enter monthly stipend, such as 40000" optional error={errors.stipend} {...register('stipend')} />
          <Input label="Bond or service agreement" placeholder="Enter terms, such as 2 years" optional error={errors.bond} {...register('bond')} />
        </Part>
        <Part title="Who can apply">
          <div className="sm:col-span-2">
            <Controller name="eligibleBranches" control={control} render={({ field }) => (
              <CheckboxGroup label="Eligible departments" hint="Leave all unticked if every department can apply." options={departmentOptions(meta)} value={field.value} onChange={field.onChange} />
            )} />
          </div>
          <NumberInput label="Minimum CGPA" placeholder="Enter CGPA, such as 7" optional error={errors.minimumCGPA} {...register('minimumCGPA')} />
          <NumberInput label="Active backlogs allowed" placeholder="Enter number, 0 for none" step="1" error={errors.activeBacklogsAllowed} {...register('activeBacklogsAllowed')} />
          <NumberInput label="Minimum Class 10 (%)" placeholder="Enter percentage, such as 60" optional error={errors.minimumTenth} {...register('minimumTenth')} />
          <NumberInput label="Minimum Class 12 (%)" placeholder="Enter percentage, such as 60" optional error={errors.minimumTwelfth} {...register('minimumTwelfth')} />
          <Input label="Graduation years" optional placeholder="2026, 2027" hint="Leave empty for every batch" error={errors.graduationYears} {...register('graduationYears')} />
        </Part>
        <Part title="Applying">
          <label className="flex items-start gap-2.5 sm:col-span-2">
            <input type="checkbox" className="mt-1 size-4 accent-brand" {...register('acceptsApplications')} />
            <span>Take applications in PlacementIQ<span className="block text-sm text-ink-3">Eligible students can apply while the company is Upcoming or Registration Open. Otherwise the page is for information only.</span></span>
          </label>
          <Input label="Last day to apply" type="date" optional error={errors.applicationDeadline} {...register('applicationDeadline')} />
        </Part>
        <Repeater control={control} name="rounds" label="Rounds" noun="round" max={15} hint="In order. Only applicants see the joining link." blank={{ name: '', kind: 'Other', startsAt: '', venue: '', link: '', instructions: '' }}>
          {(p) => <>
            <Input label="Name" placeholder="Enter round name, such as Online test" error={at(errors, p)?.name} {...register(`${p}.name`)} />
            <Controller name={`${p}.kind`} control={control} render={({ field }) => <Select label="Kind" options={meta?.roundKinds ?? ['Other']} {...field} />} />
            <Input label="Date and time" type="datetime-local" optional {...register(`${p}.startsAt`)} />
            <Input label="Venue" placeholder="Enter venue" optional {...register(`${p}.venue`)} />
            <Input label="Joining link" placeholder="https://" optional error={at(errors, p)?.link} {...register(`${p}.link`)} />
            <Input label="Instructions" placeholder="Enter instructions for students" optional {...register(`${p}.instructions`)} />
          </>}
        </Repeater>
        <Repeater control={control} name="questions" label="Questions for applicants" noun="question" max={15} blank={{ text: '', required: true }}>
          {(p) => <>
            <Input label="Question" placeholder="Enter your question" wrapperClass="sm:col-span-2" error={at(errors, p)?.text} {...register(`${p}.text`)} />
            <label className="flex items-center gap-2.5"><input type="checkbox" className="size-4 accent-brand" {...register(`${p}.required`)} />Must be answered</label>
          </>}
        </Repeater>
        <Repeater control={control} name="attachments" label="Documents" noun="document" hint="Links to files, such as a job description on Google Drive." blank={{ label: '', url: '' }}>
          {(p) => <>
            <Input label="Name" placeholder="Enter document name" error={at(errors, p)?.label} {...register(`${p}.label`)} />
            <Input label="Link" placeholder="https://" error={at(errors, p)?.url} {...register(`${p}.url`)} />
          </>}
        </Repeater>
        <div className="space-y-3">
          <FormError>{error}</FormError>
          <FormActions onCancel={onClose} submitLabel={association ? 'Save changes' : 'Add opening'} loading={isSubmitting} />
        </div>
      </form>
    </Modal>
  );
}
