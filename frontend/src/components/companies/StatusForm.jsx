import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useSeason } from '../../context/SeasonContext.jsx';
import { api, applyServerErrors } from '../../services/api.js';
import { optionalCount } from '../../utils/schemas.js';
import { FormError, NumberInput, Select } from '../common/Field.jsx';
import { FormActions, Modal } from '../common/Modal.jsx';

const schema = z.object({ recruitmentStatus: z.string(), registeredCount: optionalCount, participatedCount: optionalCount });

export function StatusForm({ company, onClose, onSaved }) {
  const { meta } = useSeason();
  const [error, setError] = useState('');
  const completed = company.recruitmentStatus === 'Completed';
  const { register, handleSubmit, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { recruitmentStatus: company.recruitmentStatus, registeredCount: company.registeredCount ?? '', participatedCount: company.participatedCount ?? '' },
  });
  const submit = handleSubmit(async (values) => {
    setError('');
    try {
      await api.put(`/recruitment/${company._id}/status`, values);
      toast.success(`${company.name} updated`);
      onSaved();
      onClose();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, Object.keys(schema.shape)));
    }
  });
  return (
    <Modal title={`Update ${company.name}`} size="sm" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Select
          label="Recruitment status" error={errors.recruitmentStatus} {...register('recruitmentStatus')}
          options={(meta?.recruitmentStatuses ?? [company.recruitmentStatus]).filter((s) => completed || s !== 'Completed')}
          hint={completed ? 'Unpublish the results before changing this.' : 'Completed is set automatically when results are published.'}
        />
        <NumberInput label="Registered students" placeholder="Enter number of students" optional step="1" error={errors.registeredCount} {...register('registeredCount')} />
        <NumberInput label="Participating students" placeholder="Enter number of students" optional step="1" error={errors.participatedCount} {...register('participatedCount')} />
        <FormError>{error}</FormError>
        <FormActions onCancel={onClose} submitLabel="Save changes" loading={isSubmitting} />
      </form>
    </Modal>
  );
}
