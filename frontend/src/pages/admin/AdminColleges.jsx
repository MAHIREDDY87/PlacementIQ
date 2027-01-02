import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button, IconButton } from '../../components/common/Button.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { FormError, Input } from '../../components/common/Field.jsx';
import { FormActions, Modal } from '../../components/common/Modal.jsx';
import { Panel } from '../../components/common/Page.jsx';
import { EmptyState, Loadable, Skeleton } from '../../components/common/States.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { api, errorMessage } from '../../services/api.js';
import { number } from '../../utils/format.js';

const toDomains = (text) => text.split(',').map((d) => d.trim().replace(/^@/, '')).filter(Boolean);

function CollegeForm({ college, onClose, onSaved }) {
  const [form, setForm] = useState({ name: college?.name ?? '', emailDomains: college?.emailDomains.join(', ') ?? '', website: college?.website ?? '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const bind = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const body = { ...form, emailDomains: toDomains(form.emailDomains) };
    try {
      await (college ? api.put(`/colleges/${college._id}`, body) : api.post('/colleges', body));
      toast.success(college ? 'College updated' : 'College added');
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={college ? `Edit ${college.name}` : 'Add a college'} onClose={onClose}>
      <form onSubmit={save} noValidate className="space-y-4">
        <Input label="College name" placeholder="Enter college name" {...bind('name')} />
        <Input label="Email domains" placeholder="college.ac.in" hint="For example iitism.ac.in. Separate with commas. New accounts with these addresses join this college." {...bind('emailDomains')} />
        <Input label="Website" placeholder="https://" optional type="url" {...bind('website')} />
        <FormError>{error}</FormError>
        <FormActions onCancel={onClose} submitLabel={college ? 'Save changes' : 'Add college'} loading={busy} />
      </form>
    </Modal>
  );
}

function DomainForm({ domains, onSaved }) {
  const [text, setText] = useState(domains.join(', '));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.put('/admin/settings', { allowedEmailDomains: toDomains(text) });
      toast.success('Email endings saved');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={save} noValidate className="flex flex-wrap items-start gap-3">
      <Input label="Allowed email endings" placeholder="ac.in, edu.in" wrapperClass="min-w-64 flex-1 max-w-lg" value={text} onChange={(e) => setText(e.target.value)} error={error} hint="For example, ac.in allows every college under it, and yourcollege.ac.in allows only yours. Separate with commas. Leave empty to close registration." />
      <Button type="submit" variant="secondary" loading={busy} className="mt-6.5">Save endings</Button>
    </form>
  );
}

export default function AdminColleges() {
  const { user, openCollege } = useAuth();
  const { data, error, loading, reload } = useApi('/colleges');
  const settings = useApi('/admin/settings');
  const [dialog, setDialog] = useState(null);
  const open = (id) => openCollege(id).catch((e) => toast.error(errorMessage(e)));
  const columns = [
    { key: 'name', header: 'College', className: 'min-w-56', cell: (c) => <><span className="block font-semibold">{c.name}</span><span className="block text-sm text-ink-3">{c.emailDomains.join(', ')}</span></> },
    { key: 'users', header: 'Accounts', align: 'right', cell: (c) => number(c.users) },
    {
      key: 'actions', header: <span className="sr-only">Actions</span>, className: 'whitespace-nowrap text-right',
      cell: (c) => <>{c._id === user.college.id ? <span className="mr-3 text-sm font-medium text-good">Open now</span> : <Button variant="secondary" size="sm" className="mr-1" onClick={() => open(c._id)}>Open</Button>}<IconButton label={`Edit ${c.name}`} icon={Pencil} onClick={() => setDialog({ college: c })} /></>,
    },
  ];
  return (
    <div className="space-y-6">
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl text-ink-2">Each college sees only its own companies, results and accounts. Open one to work on it. To give a college its own placement admin, open it and change an account’s role.</p>
          <Button icon={Plus} onClick={() => setDialog({})}>Add college</Button>
        </div>
        <DataTable caption="Colleges" columns={columns} rows={data?.items} loading={loading} error={error} onRetry={reload} empty={<EmptyState title="No colleges yet" />} />
      </div>
      <Panel title="Student registration" description="Only addresses with these endings can create an account. A new college is added when its first student registers.">
        <Loadable query={settings} skeleton={<Skeleton className="h-16" />}>{(s) => <DomainForm domains={s.allowedEmailDomains} onSaved={settings.reload} />}</Loadable>
      </Panel>
      {dialog && <CollegeForm college={dialog.college} onClose={() => setDialog(null)} onSaved={reload} />}
    </div>
  );
}
