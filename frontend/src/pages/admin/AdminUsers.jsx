import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button, IconButton } from '../../components/common/Button.jsx';
import { DataTable, Pagination } from '../../components/common/DataTable.jsx';
import { FilterSelect, SearchInput } from '../../components/common/Field.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import { FilterBar } from '../../components/common/Page.jsx';
import { EmptyState } from '../../components/common/States.jsx';
import { UserForm } from '../../components/admin/UserForm.jsx';
import { departmentOptions } from '../../components/companies/options.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useFilters } from '../../hooks/useFilters.js';
import { api } from '../../services/api.js';
import { date, shortDepartment } from '../../utils/format.js';

export default function AdminUsers() {
  const { user: me } = useAuth();
  const { meta } = useSeason();
  const [filters, setFilters] = useFilters({ search: '', role: '', department: '', sort: 'name', page: 1 });
  const { data, error, loading, reload } = useApi('/admin/users', { ...filters, limit: 20 });
  const [dialog, setDialog] = useState(null);
  const columns = [
    { key: 'name', header: 'Name', sort: 'name', className: 'min-w-52', cell: (u) => <><span className="block font-semibold">{u.name}{!u.isActive && <span className="ml-2 text-sm font-medium text-bad">Deactivated</span>}</span><span className="block text-sm text-ink-3">{u.email}</span></> },
    { key: 'role', header: 'Role', cell: (u) => (u.role === 'admin' ? 'Placement admin' : 'Student') },
    { key: 'department', header: 'Department', cell: (u) => shortDepartment(u.department) ?? '–' },
    { key: 'year', header: 'Graduates', align: 'right', cell: (u) => u.graduationYear ?? '–' },
    { key: 'created', header: 'Joined', sort: 'createdAt', descFirst: true, className: 'whitespace-nowrap', cell: (u) => date(u.createdAt) },
    {
      key: 'actions', header: <span className="sr-only">Actions</span>, className: 'whitespace-nowrap text-right',
      cell: (u) => <><IconButton label={`Edit ${u.name}`} icon={Pencil} onClick={() => setDialog({ type: 'form', user: u })} /><IconButton label={`Delete ${u.name}`} icon={Trash2} disabled={u._id === me.id} onClick={() => setDialog({ type: 'delete', user: u })} /></>,
    },
  ];
  return (
    <>
      <FilterBar>
        <SearchInput placeholder="Search name or email" value={filters.search} onChange={(search) => setFilters({ search })} />
        <FilterSelect label="Role" all="All roles" options={[{ value: 'student', label: 'Students' }, { value: 'admin', label: 'Admins' }]} value={filters.role} onChange={(role) => setFilters({ role })} />
        <FilterSelect label="Department" all="All departments" options={departmentOptions(meta)} value={filters.department} onChange={(department) => setFilters({ department })} />
        <Button icon={Plus} className="ml-auto" onClick={() => setDialog({ type: 'form' })}>Add account</Button>
      </FilterBar>
      <DataTable caption="Accounts" columns={columns} rows={data?.items} loading={loading} error={error} onRetry={reload} sort={filters.sort} onSort={(sort) => setFilters({ sort })} empty={<EmptyState title="No accounts match" />} footer={<Pagination pagination={data?.pagination} noun="account" onPage={(page) => setFilters({ page })} />} />
      {dialog?.type === 'form' && <UserForm user={dialog.user} onClose={() => setDialog(null)} onSaved={reload} />}
      {dialog?.type === 'delete' && (
        <ConfirmDialog title={`Delete ${dialog.user.name}'s account?`} confirmLabel="Delete account" onClose={() => setDialog(null)} onConfirm={async () => { await api.delete(`/admin/users/${dialog.user._id}`); toast.success('Account deleted'); reload(); }}>
          Their submissions are deleted too. Students with offers cannot be deleted; deactivate them instead.
        </ConfirmDialog>
      )}
    </>
  );
}
