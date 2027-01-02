import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { api, applyServerErrors } from '../../services/api.js';
import { dateInput, shortDepartment } from '../../utils/format.js';
import { requiredDate, requiredMoney } from '../../utils/schemas.js';
import { FormError, Input, NumberInput, Select } from '../common/Field.jsx';
import { FormActions, Modal } from '../common/Modal.jsx';
import { RecordPicker } from '../common/RecordPicker.jsx';

const record = (message) => z.any().refine(Boolean, message);
const schema = z.object({
  student: record('Choose a student'),
  company: record('Choose a company'),
  roleId: z.string().min(1, 'Choose a role'),
  package: requiredMoney,
  selectionDate: requiredDate,
  offerStatus: z.string(),
  verificationStatus: z.string(),
});

export function OfferForm({ offer, onClose, onSaved }) {
  const { meta, placementYear } = useSeason();
  const [error, setError] = useState('');
  const { register, control, handleSubmit, watch, setValue, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      student: offer?.studentId ?? null, company: offer?.companyId ?? null, roleId: offer?.roleId?._id ?? '', package: offer?.package ?? '',
      selectionDate: dateInput(offer?.selectionDate), offerStatus: offer?.offerStatus ?? 'Selected', verificationStatus: offer?.verificationStatus ?? 'Pending',
    },
  });
  const company = watch('company');
  const { data: detail } = useApi(company ? `/companies/${company._id}` : null);
  const roles = [...new Map((detail?.associations ?? []).map((a) => [a.roleId._id, { value: a.roleId._id, label: a.roleId.roleName }])).values()];

  const submit = handleSubmit(async ({ student, company: chosen, ...values }) => {
    setError('');
    try {
      if (offer) await api.put(`/student-offers/${offer._id}`, values);
      else await api.post('/student-offers', { ...values, studentId: student._id, companyId: chosen._id });
      toast.success(offer ? 'Offer updated' : 'Offer added');
      onSaved();
      onClose();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, ['roleId', 'package', 'selectionDate', 'offerStatus', 'verificationStatus']));
    }
  });
  const picker = (name, props) => <Controller name={name} control={control} render={({ field }) => <RecordPicker value={field.value} onChange={(v) => { field.onChange(v); if (name === 'company') setValue('roleId', ''); }} error={errors[name]} {...props} />} />;
  const select = (name, props) => <Controller name={name} control={control} render={({ field }) => <Select error={errors[name]} {...props} {...field} />} />;

  return (
    <Modal title={offer ? 'Edit offer' : 'Add a student offer'} description={offer ? `${offer.studentId?.name}, ${offer.companyId?.name}` : 'Only verified offers count in placement figures.'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {!offer && picker('student', { label: 'Student', url: '/admin/users', params: { role: 'student' }, placeholder: 'Search by name or email', describe: (s) => ({ title: s.name, detail: `${s.email}, ${shortDepartment(s.department)}` }) })}
        {!offer && picker('company', { label: 'Company', url: '/companies', params: { placementYear, sort: 'name' }, placeholder: 'Search by name', describe: (c) => ({ title: `${c.name}, ${c.placementYear}`, detail: c.recruitmentStatus }) })}
        {select('roleId', { label: 'Role', placeholder: company ? 'Choose' : 'Choose a company first', options: roles, disabled: !company })}
        <NumberInput label="Package (LPA)" placeholder="Enter package, such as 12.5" error={errors.package} {...register('package')} />
        <Input label="Selection date" type="date" error={errors.selectionDate} {...register('selectionDate')} />
        {select('offerStatus', { label: 'Offer status', options: meta?.offerStatuses })}
        {select('verificationStatus', { label: 'Verification', options: meta?.verificationStatuses, hint: 'Verify once you have seen the offer letter or company list' })}
        <div className="space-y-3 sm:col-span-2">
          <FormError>{error}</FormError>
          <FormActions onCancel={onClose} submitLabel={offer ? 'Save changes' : 'Add offer'} loading={isSubmitting} />
        </div>
      </form>
    </Modal>
  );
}
