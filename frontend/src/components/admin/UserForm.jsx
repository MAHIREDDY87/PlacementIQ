import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSeason } from '../../context/SeasonContext.jsx';
import { api, applyServerErrors } from '../../services/api.js';
import { graduationYear, newPassword, required } from '../../utils/schemas.js';
import { FormError, Input, NumberInput, PasswordInput, Select } from '../common/Field.jsx';
import { FormActions, Modal } from '../common/Modal.jsx';

const schemaFor = (editing) =>
  z
    .object({
      name: required('Full name', 100),
      email: z.email('Enter a valid email address'),
      role: z.string(),
      collegeName: z.string().trim().max(150, 'Must be 150 characters or fewer'),
      department: z.string(),
      graduationYear: z.union([z.literal('').transform(() => null), graduationYear]),
      isActive: z.boolean(),
      password: editing ? z.union([z.literal(''), newPassword]) : newPassword,
    })
    .refine((v) => v.role !== 'student' || v.department, { path: ['department'], message: 'Choose a department' });

export function UserForm({ user, onClose, onSaved }) {
  const { user: me } = useAuth();
  const { meta } = useSeason();
  const [error, setError] = useState('');
  const isSelf = user?._id === me.id;
  const { register, handleSubmit, watch, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schemaFor(Boolean(user))),
    defaultValues: {
      name: user?.name ?? '', email: user?.email ?? '', role: user?.role ?? 'student', collegeName: user?.collegeName ?? '', department: user?.department ?? '',
      graduationYear: user?.graduationYear ?? '', isActive: user?.isActive ?? true, password: '',
    },
  });
  const submit = handleSubmit(async ({ isActive, password, ...values }) => {
    setError('');
    const body = { ...values, department: values.department || null, ...(password && { password }) };
    try {
      if (user) await api.put(`/admin/users/${user._id}`, { ...body, isActive });
      else await api.post('/admin/users', body);
      toast.success(user ? 'Account updated' : 'Account added');
      onSaved();
      onClose();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, ['name', 'email', 'role', 'collegeName', 'department', 'graduationYear', 'password']));
    }
  });
  return (
    <Modal title={user ? `Edit ${user.name}` : 'Add an account'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Input label="Full name" error={errors.name} {...register('name')} />
        <Input label="Email" type="email" error={errors.email} {...register('email')} />
        <Select label="Account role" options={(isSelf ? ['admin'] : ['student', 'admin']).map((r) => ({ value: r, label: r === 'admin' ? 'Placement admin' : 'Student' }))} hint={isSelf ? 'You cannot change your own role' : undefined} error={errors.role} {...register('role')} />
        <Select label="Department" optional={watch('role') === 'admin'} placeholder="None" options={meta?.departments} error={errors.department} {...register('department')} />
        <Input label="College name" optional error={errors.collegeName} {...register('collegeName')} />
        <NumberInput label="Graduation year" optional step="1" error={errors.graduationYear} {...register('graduationYear')} />
        <PasswordInput label={user ? 'Reset password' : 'Temporary password'} autoComplete="new-password" error={errors.password} hint={user ? 'Leave empty to keep the current one' : 'Share it privately and ask them to change it'} {...register('password')} />
        {user && !isSelf && <label className="flex items-center gap-2.5 sm:col-span-2"><input type="checkbox" className="size-4 accent-brand" {...register('isActive')} />Can sign in</label>}
        <div className="space-y-3 sm:col-span-2">
          <FormError>{error}</FormError>
          <FormActions onCancel={onClose} submitLabel={user ? 'Save changes' : 'Add account'} loading={isSubmitting} />
        </div>
      </form>
    </Modal>
  );
}
