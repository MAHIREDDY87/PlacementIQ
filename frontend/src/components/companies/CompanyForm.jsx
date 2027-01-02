import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { api, applyServerErrors } from '../../services/api.js';
import { dateInput } from '../../utils/format.js';
import { optionalMoney, optionalText, optionalUrl, required, requiredDate } from '../../utils/schemas.js';
import { Button, IconButton } from '../common/Button.jsx';
import { FormError, Input, NumberInput, Select, Textarea } from '../common/Field.jsx';
import { FormActions, Modal } from '../common/Modal.jsx';
import { roleOptions, suggestRole } from './options.js';

const schema = z.object({
  name: required('Company name', 120),
  companyType: z.string().min(1, 'Choose a type'),
  visitDate: requiredDate,
  placementYear: z.string().min(1, 'Choose a season'),
  driveType: z.string(),
  recruitmentStatus: z.string(),
  location: optionalText,
  website: optionalUrl,
  logo: optionalUrl,
  description: optionalText,
  notes: optionalText,
  sourceType: z.string(),
  sourceName: optionalText,
  sourceUrl: optionalUrl,
  verification: z.string(),
  roles: z.array(z.object({ originalJobTitle: required('Job title', 150), roleId: z.string().min(1, 'Choose a role'), package: optionalMoney })),
});

export function CompanyForm({ company, onClose, onSaved }) {
  const { meta, seasons, placementYear } = useSeason();
  const { data: roles } = useApi(company ? null : '/roles', { limit: 100 });
  const [error, setError] = useState('');
  const c = company ?? {};
  const { register, control, handleSubmit, setValue, getValues, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: c.name ?? '', companyType: c.companyType ?? '', visitDate: dateInput(c.visitDate),
      placementYear: c.placementYear ?? (placementYear || seasons.find((s) => s.isActive)?.name || ''),
      driveType: c.driveType ?? 'On-campus', recruitmentStatus: c.recruitmentStatus ?? 'Upcoming', location: c.location ?? '',
      website: c.website ?? '', logo: c.logo ?? '', description: c.description ?? '', notes: c.notes ?? '', roles: [],
      sourceType: c.sourceType ?? 'Placement cell', sourceName: c.sourceName ?? '', sourceUrl: c.sourceUrl ?? '', verification: c.verification ?? (company ? 'Unverified' : 'Pending verification'),
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'roles' });
  // Completed is reached by publishing results, so it is offered only when it is already set.
  const statuses = (meta?.recruitmentStatuses ?? []).filter((s) => s !== 'Completed' || c.recruitmentStatus === 'Completed');

  const submit = handleSubmit(async ({ roles: newRoles, ...values }) => {
    setError('');
    try {
      const { data } = company ? await api.put(`/companies/${company._id}`, values) : await api.post('/companies', { ...values, roles: newRoles });
      toast.success(company ? 'Company updated' : 'Company added');
      onSaved(data);
      onClose();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, Object.keys(schema.shape)));
    }
  });
  const select = (name, props) => <Controller name={name} control={control} render={({ field }) => <Select error={errors[name]} {...props} {...field} />} />;

  return (
    <Modal title={company ? `Edit ${company.name}` : 'Add a company'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Input label="Company name" placeholder="Enter company name" error={errors.name} {...register('name')} />
        {select('companyType', { label: 'Company type', placeholder: 'Choose', options: meta?.companyTypes })}
        {select('placementYear', { label: 'Placement season', placeholder: 'Choose', options: seasons.map((s) => s.name), hint: seasons.length ? undefined : 'Create a season in the Admin Panel first' })}
        <Input label="Visit date" type="date" error={errors.visitDate} {...register('visitDate')} />
        {select('recruitmentStatus', { label: 'Recruitment status', options: statuses })}
        {select('driveType', { label: 'Drive type', options: meta?.driveTypes })}
        <Input label="Job location" placeholder="Enter city, or Remote" optional error={errors.location} {...register('location')} />
        <Input label="Website" optional type="url" placeholder="https://" error={errors.website} {...register('website')} />
        <Input label="Logo URL" optional type="url" placeholder="https://" wrapperClass="sm:col-span-2" error={errors.logo} {...register('logo')} />
        <Textarea label="Description" placeholder="Enter what the company does" optional wrapperClass="sm:col-span-2" error={errors.description} {...register('description')} />
        <Textarea label="Additional notes" placeholder="Enter notes for the placement cell" optional rows={2} hint="Visible to admins only" wrapperClass="sm:col-span-2" error={errors.notes} {...register('notes')} />
        <fieldset className="grid gap-4 rounded-xl border border-line p-4 sm:col-span-2 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold">Source of this record</legend>
          {select('sourceType', { label: 'Where it came from', options: meta?.sourceTypes })}
          {select('verification', { label: 'Checked?', options: meta?.recordVerification, hint: 'Verified means the name and visit date were checked' })}
          <Input label="Source name" optional placeholder="Placement notice, sheet or report" error={errors.sourceName} {...register('sourceName')} />
          <Input label="Source link" optional type="url" placeholder="https://" error={errors.sourceUrl} {...register('sourceUrl')} />
        </fieldset>
        {!company && (
          <fieldset className="space-y-3 rounded-xl border border-line p-4 sm:col-span-2">
            <legend className="px-1 text-sm font-semibold">Job roles offered</legend>
            {fields.map((field, i) => {
              const title = register(`roles.${i}.originalJobTitle`);
              return (
                <div key={field.id} className="grid items-start gap-3 sm:grid-cols-[1fr_1fr_7rem_auto]">
                  <Input
                    label="Job title" placeholder="Enter job title" error={errors.roles?.[i]?.originalJobTitle} {...title}
                    onBlur={(e) => {
                      title.onBlur(e);
                      const match = suggestRole(e.target.value, roles?.items);
                      if (match && !getValues(`roles.${i}.roleId`)) setValue(`roles.${i}.roleId`, match._id, { shouldValidate: true });
                    }}
                  />
                  <Controller name={`roles.${i}.roleId`} control={control} render={({ field: f }) => <Select label="Standardized role" placeholder="Choose" options={roleOptions(roles?.items)} error={errors.roles?.[i]?.roleId} {...f} />} />
                  <NumberInput label="LPA" placeholder="12.5" error={errors.roles?.[i]?.package} {...register(`roles.${i}.package`)} />
                  <IconButton label={`Remove role ${i + 1}`} icon={Trash2} className="sm:mt-6.5" onClick={() => remove(i)} />
                </div>
              );
            })}
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => append({ originalJobTitle: '', roleId: '', package: '' })}>Add role</Button>
            <p className="text-sm text-ink-3">Eligibility, deadline and skills can be set on the company page afterwards.</p>
          </fieldset>
        )}
        <div className="space-y-3 sm:col-span-2">
          <FormError>{error}</FormError>
          <FormActions onCancel={onClose} submitLabel={company ? 'Save changes' : 'Add company'} loading={isSubmitting} />
        </div>
      </form>
    </Modal>
  );
}
