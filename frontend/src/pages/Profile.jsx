import { zodResolver } from '@hookform/resolvers/zod';
import { Camera } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Avatar } from '../components/common/Avatar.jsx';
import { Button } from '../components/common/Button.jsx';
import { FormError, Input, PasswordInput, Textarea } from '../components/common/Field.jsx';
import { ConfirmDialog } from '../components/common/Modal.jsx';
import { DefinitionList, PageHeader, Panel } from '../components/common/Page.jsx';
import { Loadable, Skeleton } from '../components/common/States.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { api, applyServerErrors, errorMessage } from '../services/api.js';
import { uploadPhoto } from '../utils/files.js';
import { date, lpa } from '../utils/format.js';
import { newPassword, optionalText, required } from '../utils/schemas.js';

const passwordSchema = z
  .object({ currentPassword: z.string().min(1, 'Enter your current password'), newPassword, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });

function PasswordPanel() {
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(passwordSchema) });
  const submit = handleSubmit(async ({ currentPassword, newPassword: next }) => {
    setError('');
    try {
      await api.put('/auth/password', { currentPassword, newPassword: next });
      reset({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('Password changed. Other devices are signed out.');
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, ['currentPassword', 'newPassword']));
    }
  });
  return (
    <Panel title="Change password">
      <form onSubmit={submit} noValidate className="space-y-4">
        <PasswordInput label="Current password" placeholder="Enter current password" autoComplete="current-password" error={errors.currentPassword} {...register('currentPassword')} />
        <PasswordInput label="New password" placeholder="Enter new password" autoComplete="new-password" error={errors.newPassword} hint="8 or more characters, with a letter and a number" {...register('newPassword')} />
        <PasswordInput label="Confirm new password" placeholder="Enter new password again" autoComplete="new-password" error={errors.confirm} {...register('confirm')} />
        <FormError>{error}</FormError>
        <Button type="submit" loading={isSubmitting}>Change password</Button>
      </form>
    </Panel>
  );
}

function OwnOffers() {
  const query = useApi('/student-offers/mine');
  const [answer, setAnswer] = useState(null);
  const canAnswer = (o) => o.verificationStatus === 'Verified' && ['Selected', 'Offer Received'].includes(o.offerStatus);
  return (
    <Panel title="My offers" description="Only you and the placement cell can see these.">
      <Loadable query={query} skeleton={<Skeleton className="h-16" />}>
        {({ items }) => (items.length ? (
          <ul className="divide-y divide-line">
            {items.map((o) => (
              <li key={o._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span><span className="block font-semibold">{o.companyId?.name}</span><span className="block text-sm text-ink-3">{o.roleId?.roleName}, {date(o.selectionDate)}</span></span>
                <span className="flex items-center gap-3"><strong>{lpa(o.package)}</strong><StatusBadge status={o.offerStatus} />{canAnswer(o) && <><Button size="sm" onClick={() => setAnswer({ offer: o, offerStatus: 'Accepted' })}>Accept</Button><Button size="sm" variant="secondary" onClick={() => setAnswer({ offer: o, offerStatus: 'Declined' })}>Decline</Button></>}{o.verificationStatus !== 'Verified' && <span className="text-sm text-ink-3">Awaiting verification</span>}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-ink-2">No offers recorded yet.</p>)}
      </Loadable>
      {answer && (
        <ConfirmDialog
          title={`${answer.offerStatus === 'Accepted' ? 'Accept' : 'Decline'} the offer from ${answer.offer.companyId?.name}?`} confirmLabel={answer.offerStatus === 'Accepted' ? 'Accept offer' : 'Decline offer'}
          variant={answer.offerStatus === 'Accepted' ? 'primary' : 'danger'} onClose={() => setAnswer(null)}
          onConfirm={async () => { await api.put(`/student-offers/mine/${answer.offer._id}`, { offerStatus: answer.offerStatus }); toast.success(`Offer ${answer.offerStatus.toLowerCase()}`); query.reload(); }}
        >
          This tells your placement cell. You cannot change it here afterwards.
        </ConfirmDialog>
      )}
    </Panel>
  );
}

const submissionSchema = z.object({ companyName: required('Company name', 120), roleName: optionalText, description: z.string().trim().min(10, 'Add a little more detail (10 characters or more)').max(2000) });

function Submissions() {
  const query = useApi('/submissions/mine');
  const [error, setError] = useState('');
  const { register, handleSubmit, reset, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(submissionSchema), defaultValues: { companyName: '', roleName: '', description: '' } });
  const submit = handleSubmit(async (values) => {
    setError('');
    try {
      await api.post('/submissions', values);
      toast.success('Sent to the placement cell');
      reset();
      query.reload();
    } catch (e) {
      setError(applyServerErrors(e, setFieldError, Object.keys(submissionSchema.shape)));
    }
  });
  return (
    <Panel title="Report missing or incorrect information" description="The placement cell reviews every report before changing official records.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Input label="Company name" placeholder="Enter company name" error={errors.companyName} {...register('companyName')} />
        <Input label="Role" placeholder="Enter job title" optional error={errors.roleName} {...register('roleName')} />
        <Textarea label="What should we know?" placeholder="Enter what is missing or incorrect" error={errors.description} {...register('description')} />
        <FormError>{error}</FormError>
        <Button type="submit" loading={isSubmitting}>Send report</Button>
      </form>
      {query.data?.items.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-t border-line">
          {query.data.items.map((s) => (
            <li key={s._id} className="flex items-start justify-between gap-3 py-3">
              <span><span className="block font-medium">{s.companyName}</span><span className="block text-sm text-ink-3">Sent {date(s.createdAt)}{s.reviewNote && `. Reply: ${s.reviewNote}`}</span></span>
              <StatusBadge status={s.status} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Photo() {
  const { user, updateUser } = useAuth();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const change = async (work, message) => {
    setBusy(true);
    setProblem('');
    try {
      updateUser(await work());
      toast.success(message);
    } catch (e) {
      // Reading the picture can fail in the browser, before anything is sent.
      setProblem(e.isAxiosError ? errorMessage(e) : e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mb-6 flex flex-wrap items-center gap-5 border-b border-line pb-6">
      <Avatar id={user.id} name={user.name} photoAt={user.photoAt} size="size-24 text-3xl" />
      <div className="min-w-48 flex-1">
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label="Profile photo" onChange={(e) => { const [file] = e.target.files; e.target.value = ''; if (file) change(() => uploadPhoto(file), 'Photo saved'); }} />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={Camera} loading={busy} onClick={() => input.current.click()}>{user.photoAt ? 'Change photo' : 'Upload photo'}</Button>
          {user.photoAt && <Button size="sm" variant="secondary" disabled={busy} onClick={() => change(async () => (await api.delete('/profile/photo')).data.user, 'Photo removed')}>Remove</Button>}
        </div>
        <p className="mt-2 text-sm text-ink-3">JPG, PNG or WebP. The middle of the picture is used. Your placement cell can see it.</p>
        {problem && <p role="alert" className="mt-2 text-sm font-medium text-bad">{problem}</p>}
      </div>
    </div>
  );
}

export default function Profile() {
  const { user, isAdmin } = useAuth();
  return (
    <>
      <PageHeader title="Profile" />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Account details" description={isAdmin ? undefined : 'Contact the placement cell to correct these.'}>
          <Photo />
          <DefinitionList items={[
            ['Name', user.name], ['Email', user.email], ['Account role', isAdmin ? (user.isPlatformAdmin ? 'Platform admin' : 'Placement admin') : 'Student'],
            ['College', user.college.name],
            ...(isAdmin ? [] : [['Department', user.department], ['Graduation year', user.graduationYear ?? 'Not set']]), ['Member since', date(user.createdAt)],
          ]} />
        </Panel>
        {!isAdmin && <OwnOffers />}
        <PasswordPanel />
        {!isAdmin && <Submissions />}
      </div>
    </>
  );
}
