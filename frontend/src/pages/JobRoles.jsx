import { Briefcase, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button, IconButton } from '../components/common/Button.jsx';
import { DataTable, Pagination } from '../components/common/DataTable.jsx';
import { FilterSelect, SearchInput } from '../components/common/Field.jsx';
import { ConfirmDialog } from '../components/common/Modal.jsx';
import { FilterBar, PageHeader } from '../components/common/Page.jsx';
import { EmptyState } from '../components/common/States.jsx';
import { RoleForm } from '../components/roles/RoleForm.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { useFilters } from '../hooks/useFilters.js';
import { api } from '../services/api.js';
import { date } from '../utils/format.js';

export default function JobRoles() {
  const { isAdmin } = useAuth();
  const [filters, setFilters] = useFilters({ search: '', category: '', sort: 'roleName', page: 1 });
  const { data, error, loading, reload } = useApi('/roles', { ...filters, limit: 25 });
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  const columns = [
    { key: 'name', header: 'Role', sort: 'roleName', className: 'min-w-52', cell: (r) => <Link to={`/role-analytics?role=${r._id}`} className="font-semibold hover:text-brand hover:underline">{r.roleName}</Link> },
    { key: 'category', header: 'Standardized category', sort: 'category', cell: (r) => r.category },
    { key: 'aliases', header: 'Also known as', className: 'min-w-44', cell: (r) => r.aliases.join(', ') || <span className="text-ink-3">None</span> },
    { key: 'skills', header: 'Required skills', className: 'min-w-52', cell: (r) => r.requiredSkills.join(', ') || <span className="text-ink-3">Not listed</span> },
    { key: 'created', header: 'Created', sort: 'createdAt', descFirst: true, className: 'whitespace-nowrap', cell: (r) => date(r.createdAt) },
    ...(isAdmin ? [{
      key: 'actions', header: <span className="sr-only">Actions</span>, className: 'whitespace-nowrap text-right',
      cell: (r) => <><IconButton label={`Edit ${r.roleName}`} icon={Pencil} onClick={() => setDialog({ type: 'form', role: r })} /><IconButton label={`Delete ${r.roleName}`} icon={Trash2} onClick={() => setDialog({ type: 'delete', role: r })} /></>,
    }] : []),
  ];
  return (
    <>
      <PageHeader title="Role Names" description="Names used to count differently titled jobs together. Students see the titles companies used, not this list.">
        {isAdmin && <Button icon={Plus} onClick={() => setDialog({ type: 'form' })}>Add role</Button>}
      </PageHeader>
      <FilterBar>
        <SearchInput placeholder="Search roles, aliases or skills" value={filters.search} onChange={(search) => setFilters({ search })} />
        <FilterSelect label="Category" all="All categories" options={data?.categories ?? []} value={filters.category} onChange={(category) => setFilters({ category })} />
      </FilterBar>
      <DataTable
        caption="Job roles" columns={columns} rows={data?.items} loading={loading} error={error} onRetry={reload}
        sort={filters.sort} onSort={(sort) => setFilters({ sort })}
        empty={<EmptyState icon={Briefcase} title="No roles found">Try a different search or category.</EmptyState>}
        footer={<Pagination pagination={data?.pagination} noun="role" onPage={(page) => setFilters({ page })} />}
      />
      {dialog?.type === 'form' && <RoleForm role={dialog.role} categories={data?.categories ?? []} onClose={close} onSaved={reload} />}
      {dialog?.type === 'delete' && (
        <ConfirmDialog title={`Delete ${dialog.role.roleName}?`} confirmLabel="Delete role" onClose={close} onConfirm={async () => { await api.delete(`/roles/${dialog.role._id}`); toast.success('Role deleted'); reload(); }}>
          Only roles that no company, result or offer uses can be deleted.
        </ConfirmDialog>
      )}
    </>
  );
}
