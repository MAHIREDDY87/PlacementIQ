import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../components/common/Button.jsx';
import { FormError, Input, NumberInput, PasswordInput, Select } from '../components/common/Field.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { applyServerErrors } from '../services/api.js';
import { graduationYear, newPassword, required } from '../utils/schemas.js';

const schema = z
  .object({
    name: required('Full name', 100),
    email: z.email('Enter a valid email address'),
    password: newPassword,
    confirmPassword: z.string(),
    department: z.string().min(1, 'Choose your department'),
    graduationYear,
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

export default function Register() {
  usePageTitle('Create an account');
  const { register: createAccount } = useAuth();
  const { data: meta, error: metaError, reload } = useApi('/meta');
  const [error, setError] = useState('');
  const { register, handleSubmit, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  const submit = handleSubmit((values) => {
    setError('');
    return createAccount(values).catch((e) => setError(applyServerErrors(e, setFieldError, Object.keys(schema.shape))));
  });
  const domains = meta?.allowedEmailDomains ?? [];
  return (
    <>
      <h1 className="text-2xl font-bold">Create a student account</h1>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <Input label="Full name" autoComplete="name" error={errors.name} {...register('name')} />
        <Input label="College email" type="email" autoComplete="username" error={errors.email} placeholder="name@yourcollege.ac.in" hint={domains.length ? `The address your college gave you, ending in ${domains.join(', ')}` : undefined} {...register('email')} />
        <PasswordInput label="Password" autoComplete="new-password" error={errors.password} hint="8 or more characters, with a letter and a number" {...register('password')} />
        <PasswordInput label="Confirm password" autoComplete="new-password" error={errors.confirmPassword} {...register('confirmPassword')} />
        <Select label="Department" placeholder="Choose your department" options={meta?.departments} error={errors.department} {...register('department')} />
        <NumberInput label="Graduation year" step="1" inputMode="numeric" error={errors.graduationYear} {...register('graduationYear')} />
        {metaError && <p className="text-sm text-bad">Departments could not be loaded. <button type="button" className="font-semibold underline" onClick={reload}>Try again</button></p>}
        <FormError>{error || (meta && !domains.length && 'Registration is closed. Contact the placement cell.')}</FormError>
        <Button type="submit" loading={isSubmitting} disabled={meta && !domains.length} className="w-full">Create account</Button>
      </form>
      <p className="mt-6 text-ink-2">Already registered? <Link to="/login" className="font-semibold text-brand hover:underline">Sign in</Link></p>
    </>
  );
}
