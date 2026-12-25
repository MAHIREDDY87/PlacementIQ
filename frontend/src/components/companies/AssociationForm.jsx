import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { api, applyServerErrors } from '../../services/api.js';
import { dateInput } from '../../utils/format.js';
import { commaList, joinList, optionalCgpa, optionalCount, optionalMoney, optionalText, required } from '../../utils/schemas.js';
import { CheckboxGroup, FormError, Input, NumberInput, Select, Textarea } from '../common/Field.jsx';
import { FormActions, Modal } from '../common/Modal.jsx';
import { departmentOptions, roleOptions, suggestRole } from './options.js';

const schema = z.object({
  originalJobTitle: required('Job title', 150),
  roleId: z.string().min(1, 'Choose the standardized role'),
  description: optionalText,
  eligibleBranches: z.array(z.string()),
  minimumCGPA: optionalCgpa,
  activeBacklogsAllowed: optionalCount.transform((v) => v ?? 0),
  package: optionalMoney,
  jobLocation: optionalText,
  applicationDeadline: z.string(),
  requiredSkills: commaList,
});

/** Links a company job title to a standardized role, with its eligibility rules. */
export function AssociationForm({ companyId, association, onClose, onSaved }) {
  const { meta } = useSeason();
  const { data: roles } = useApi('/roles', { limit: 100 });
  const [error, setError] = useState('');
  const a = association ?? {};
  const { register, control, handleSubmit, setValue, getValues, watch, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      originalJobTitle: a.originalJobTitle ?? '', roleId: a.roleId?._id ?? '', description: a.description ?? '',
      eligibleBranches: a.eligibleBranches ?? [], minimumCGPA: a.minimumCGPA ?? '', activeBacklogsAllowed: a.activeBacklogsAllowed ?? 0,
      package: a.package ?? '', jobLocation: a.jobLocation ?? '', applicationDeadline: dateInput(a.applicationDeadline), requiredSkills: joinList(a.requiredSkills),
    },
  });
  const suggestion = suggestRole(watch('originalJobTitle'), roles?.items);
  const titleField = register('originalJobTitle');

  const submit = handleSubmit(async (values) => {
    setError('');
    try {
      if (association) await api.put(`/company-roles/${association._id}`, values);
      else await api.post('/company-roles', { ...values, companyId });
      toast.success(association ? 'Role updated' : 'Role added');
      onSaved();
      onClose();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, Object.keys(schema.shape)));
    }
  });

  return (
    <Modal title={association ? 'Edit role' : 'Add a role'} description="Keep the company's own job title and map it to a standardized role." onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Job title used by the company" error={errors.originalJobTitle} {...titleField}
          onBlur={(e) => { titleField.onBlur(e); if (suggestion && !getValues('roleId')) setValue('roleId', suggestion._id, { shouldValidate: true }); }}
        />
        <Controller name="roleId" control={control} render={({ field }) => (
          <Select label="Standardized role" placeholder="Choose" options={roleOptions(roles?.items)} error={errors.roleId} hint={suggestion && suggestion._id !== field.value ? `Suggested: ${suggestion.roleName}` : undefined} {...field} />
        )} />
        <NumberInput label="Package (LPA)" optional error={errors.package} {...register('package')} />
        <Input label="Job location" optional error={errors.jobLocation} {...register('jobLocation')} />
        <NumberInput label="Minimum CGPA" optional error={errors.minimumCGPA} {...register('minimumCGPA')} />
        <NumberInput label="Active backlogs allowed" step="1" error={errors.activeBacklogsAllowed} {...register('activeBacklogsAllowed')} />
        <Input label="Application deadline" type="date" optional error={errors.applicationDeadline} {...register('applicationDeadline')} />
        <Input label="Required skills" optional hint="Separate with commas" error={errors.requiredSkills} {...register('requiredSkills')} />
        <div className="sm:col-span-2">
          <Controller name="eligibleBranches" control={control} render={({ field }) => (
            <CheckboxGroup label="Eligible departments" hint="Leave all unticked if every department can apply." options={departmentOptions(meta)} value={field.value} onChange={field.onChange} />
          )} />
        </div>
        <Textarea label="Job description" optional wrapperClass="sm:col-span-2" error={errors.description} {...register('description')} />
        <div className="space-y-3 sm:col-span-2">
          <FormError>{error}</FormError>
          <FormActions onCancel={onClose} submitLabel={association ? 'Save changes' : 'Add role'} loading={isSubmitting} />
        </div>
      </form>
    </Modal>
  );
}
