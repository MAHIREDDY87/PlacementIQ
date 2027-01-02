import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '../components/common/Button.jsx';
import { FormError, Input, PasswordInput } from '../components/common/Field.jsx';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { api, applyServerErrors, errorMessage } from '../services/api.js';
import { newPassword } from '../utils/schemas.js';

const WAIT_SECONDS = 60;
const linkStyle = 'font-semibold text-brand hover:underline';
/** Asks for a code. Resolves to false when the server has no email service and only printed it. */
const sendCode = async (email) => (await api.post('/auth/forgot-password', { email })).data.emailed;

const emailSchema = z.object({ email: z.email('Enter a valid email address') });

function EmailStep({ email, onSent }) {
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(emailSchema), defaultValues: { email } });
  const submit = handleSubmit(async (values) => {
    setError('');
    try {
      onSent(values.email, await sendCode(values.email));
    } catch (e) {
      setError(errorMessage(e));
    }
  });
  return (
    <>
      <h1 className="text-2xl font-bold">Forgot password</h1>
      <p className="mt-1 text-ink-2">Enter the email of your account. We will send you a 6 digit code.</p>
      <form onSubmit={submit} noValidate className="mt-7 space-y-5">
        <Input label="Email" placeholder="Enter your college email" type="email" autoComplete="username" error={errors.email} {...register('email')} />
        <FormError>{error}</FormError>
        <Button type="submit" loading={isSubmitting} className="w-full">Send code</Button>
      </form>
    </>
  );
}

const resetSchema = z
  .object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digits from the email'), newPassword, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });

function CodeStep({ email, emailed, onDone, onChangeEmail }) {
  const [error, setError] = useState('');
  const [wait, setWait] = useState(WAIT_SECONDS);
  const { register, handleSubmit, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(resetSchema) });
  useEffect(() => {
    if (!wait) return undefined;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const submit = handleSubmit(async (values) => {
    setError('');
    try {
      await api.post('/auth/reset-password', { email, code: values.code, newPassword: values.newPassword });
      onDone();
    } catch (e) {
      const message = applyServerErrors(e, setFieldError, ['code', 'newPassword']);
      setError(e.response?.data?.details ? '' : message);
    }
  });
  const again = async () => {
    setWait(WAIT_SECONDS);
    setError('');
    try {
      if (await sendCode(email)) toast.success('A new code is on its way. The old one no longer works.');
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <>
      <h1 className="text-2xl font-bold">Set a new password</h1>
      {!emailed && <p role="alert" className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-sm font-medium text-warn">No email was sent. This server has no email service yet, so the code is printed in the server&apos;s window.</p>}
      {emailed && <p className="mt-1 text-ink-2">We sent a 6 digit code to <strong className="break-all">{email}</strong>. It works for 10 minutes. If you do not see it, check your spam folder.</p>}
      <form onSubmit={submit} noValidate className="mt-7 space-y-5">
        <Input label="6 digit code" placeholder="Enter 6 digit OTP" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus error={errors.code} {...register('code')} />
        <PasswordInput label="New password" placeholder="Enter new password" autoComplete="new-password" error={errors.newPassword} hint="8 or more characters, with a letter and a number" {...register('newPassword')} />
        <PasswordInput label="Confirm new password" placeholder="Enter new password again" autoComplete="new-password" error={errors.confirm} {...register('confirm')} />
        <FormError>{error}</FormError>
        <Button type="submit" loading={isSubmitting} className="w-full">Update password</Button>
      </form>
      <p className="mt-6 flex flex-wrap justify-between gap-3 text-ink-2">
        {wait ? <span>Send another code in {wait} s</span> : <button type="button" className={linkStyle} onClick={again}>Send another code</button>}
        <button type="button" className={linkStyle} onClick={onChangeEmail}>Use another email</button>
      </p>
    </>
  );
}

export default function ForgotPassword() {
  usePageTitle('Forgot password');
  const { state } = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState(state?.email ?? '');
  const [sent, setSent] = useState(null);
  const done = () => {
    toast.success('Password updated. Sign in with your new password.');
    navigate('/login', { replace: true, state: { ...state, email } });
  };
  return (
    <>
      {sent
        ? <CodeStep email={email} emailed={sent.emailed} onDone={done} onChangeEmail={() => setSent(null)} />
        : <EmailStep email={email} onSent={(value, emailed) => { setEmail(value); setSent({ emailed }); }} />}
      <p className="mt-6 text-ink-2"><Link to="/login" state={state} className={linkStyle}>Back to sign in</Link></p>
    </>
  );
}
