import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useSeason } from '../../context/SeasonContext.jsx';
import { api, applyServerErrors } from '../../services/api.js';
import { dateInput, shortDepartment } from '../../utils/format.js';
import { optionalCount, requiredDate } from '../../utils/schemas.js';
import { FormError, Input, NumberInput } from '../common/Field.jsx';
import { FormActions, Modal } from '../common/Modal.jsx';

const schema = z.object({
  name: z.string().trim().regex(/^\d{4}-\d{2}$/, 'Use a format like 2025-26'),
  startDate: requiredDate,
  endDate: requiredDate,
  isActive: z.boolean(),
  counts: z.array(optionalCount),
});

export function SeasonForm({ season, onClose, onSaved }) {
  const { meta } = useSeason();
  const departments = meta?.departments ?? [];
  const [error, setError] = useState('');
  const { register, handleSubmit, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: season?.name ?? '', startDate: dateInput(season?.startDate), endDate: dateInput(season?.endDate), isActive: season?.isActive ?? false,
      counts: departments.map((d) => season?.eligibleStudents.find((e) => e.department === d)?.count ?? ''),
    },
  });
  const submit = handleSubmit(async ({ counts, ...values }) => {
    setError('');
    const eligibleStudents = departments.map((department, i) => ({ department, count: counts[i] })).filter((e) => e.count !== null);
    try {
      if (season) await api.put(`/seasons/${season._id}`, { ...values, eligibleStudents });
      else await api.post('/seasons', { ...values, eligibleStudents });
      toast.success(season ? 'Season updated' : 'Season added');
      onSaved();
      onClose();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, ['name', 'startDate', 'endDate']));
    }
  });
  return (
    <Modal title={season ? `Edit ${season.name}` : 'Add a placement season'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="Season" placeholder="2025-26" error={errors.name} {...register('name')} />
          <Input label="Start date" type="date" error={errors.startDate} {...register('startDate')} />
          <Input label="End date" type="date" error={errors.endDate} {...register('endDate')} />
        </div>
        <label className="flex items-center gap-2.5"><input type="checkbox" className="size-4 accent-brand" {...register('isActive')} />This is the current season</label>
        <fieldset>
          <legend className="font-semibold">Eligible students</legend>
          <p className="mb-3 text-sm text-ink-2">Placement percentage is students placed divided by these counts. Fill in every department that has eligible students and leave the rest empty. Leaving out a department with eligible students makes the percentage too high.</p>
          <div className="grid gap-4 sm:grid-cols-3">
            {departments.map((d, i) => <NumberInput key={d} label={shortDepartment(d)} step="1" error={errors.counts?.[i]} {...register(`counts.${i}`)} />)}
          </div>
        </fieldset>
        <FormError>{error}</FormError>
        <FormActions onCancel={onClose} submitLabel={season ? 'Save changes' : 'Add season'} loading={isSubmitting} />
      </form>
    </Modal>
  );
}
