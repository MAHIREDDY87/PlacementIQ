import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '../components/common/Button.jsx';
import { FormError, Input, PasswordInput } from '../components/common/Field.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { errorMessage } from '../services/api.js';

const schema = z.object({ email: z.email('Enter a valid email address'), password: z.string().min(1, 'Enter your password') });

export default function Login() {
  usePageTitle('Sign in');
  const { login } = useAuth();
  const { state } = useLocation();
  const [error, setError] = useState('');
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { email: state?.email ?? '', password: '' } });
  // Once signed in, the route guard redirects according to the account's role.
  const submit = handleSubmit((values) => {
    setError('');
    return login(values).catch((e) => setError(errorMessage(e)));
  });
  return (
    <>
      <h1 className="text-2xl font-bold">Sign in</h1>
      <p className="mt-1 text-ink-2">Use your college email address.</p>
      <form onSubmit={submit} noValidate className="mt-7 space-y-5">
        <Input label="Email" type="email" autoComplete="username" error={errors.email} {...register('email')} />
        <PasswordInput label="Password" autoComplete="current-password" error={errors.password} {...register('password')} />
        <FormError>{error}</FormError>
        <Button type="submit" loading={isSubmitting} className="w-full">Sign in</Button>
        <p className="text-center"><Link to="/forgot-password" state={{ ...state, email: watch('email') }} className="font-semibold text-brand hover:underline">Forgot password?</Link></p>
      </form>
      <p className="mt-6 text-ink-2">New here? <Link to="/register" className="font-semibold text-brand hover:underline">Create a student account</Link></p>
    </>
  );
}
