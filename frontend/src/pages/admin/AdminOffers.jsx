import { BadgeCheck, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button, IconButton } from '../../components/common/Button.jsx';
import { DataTable, Pagination } from '../../components/common/DataTable.jsx';
import { FilterSelect, SearchInput } from '../../components/common/Field.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import { ExportButton, FilterBar } from '../../components/common/Page.jsx';
import { EmptyState } from '../../components/common/States.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { OfferForm } from '../../components/placement/OfferForm.jsx';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useFilters } from '../../hooks/useFilters.js';
import { api, errorMessage } from '../../services/api.js';
import { date, lpa, shortDepartment } from '../../utils/format.js';

export default function AdminOffers() {
  const { placementYear, meta, loading } = useSeason();
  const [filters, setFilters] = useFilters({ search: '', status: '', verification: '', sort: '-selectionDate', page: 1 });
  const [dialog, setDialog] = useState(null);
  const { data, error, loading: fetching, reload } = useApi(loading ? null : '/student-offers', {
    placementYear, search: filters.search, offerStatus: filters.status, verificationStatus: filters.verification, sort: filters.sort, page: filters.page, limit: 20,
  });
  const verify = async (offer) => {
    try {
      await api.put(`/student-offers/${offer._id}`, { verificationStatus: 'Verified' });
      toast.success(`Offer for ${offer.studentId?.name} verified`);
      reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const columns = [
    { key: 'student', header: 'Student', className: 'min-w-48', cell: (o) => <><span className="block font-semibold">{o.studentId?.name}</span><span className="block text-sm text-ink-3">{shortDepartment(o.studentId?.department)}</span></> },
    { key: 'company', header: 'Company', className: 'min-w-44', cell: (o) => <><span className="block">{o.companyId?.name}</span><span className="block text-sm text-ink-3">{o.roleId?.roleName}</span></> },
    { key: 'season', header: 'Season', className: 'whitespace-nowrap', cell: (o) => o.placementYear },
    { key: 'package', header: 'Package', align: 'right', sort: 'package', descFirst: true, className: 'whitespace-nowrap', cell: (o) => lpa(o.package) },
    { key: 'date', header: 'Selected on', sort: 'selectionDate', descFirst: true, className: 'whitespace-nowrap', cell: (o) => date(o.selectionDate) },
    { key: 'status', header: 'Offer', cell: (o) => <StatusBadge status={o.offerStatus} /> },
    { key: 'verification', header: 'Verification', cell: (o) => <StatusBadge status={o.verificationStatus} /> },
    {
      key: 'actions', header: <span className="sr-only">Actions</span>, className: 'whitespace-nowrap text-right',
      cell: (o) => <>
        {o.verificationStatus === 'Pending' && <IconButton label={`Verify offer for ${o.studentId?.name}`} icon={BadgeCheck} onClick={() => verify(o)} />}
        <IconButton label={`Edit offer for ${o.studentId?.name}`} icon={Pencil} onClick={() => setDialog({ type: 'form', offer: o })} />
        <IconButton label={`Delete offer for ${o.studentId?.name}`} icon={Trash2} onClick={() => setDialog({ type: 'delete', offer: o })} />
      </>,
    },
  ];
  return (
    <>
      <FilterBar>
        <SearchInput placeholder="Search student or company" value={filters.search} onChange={(search) => setFilters({ search })} />
        <FilterSelect label="Offer status" all="All offers" options={meta?.offerStatuses ?? []} value={filters.status} onChange={(status) => setFilters({ status })} />
        <FilterSelect label="Verification" all="Any verification" options={meta?.verificationStatuses ?? []} value={filters.verification} onChange={(verification) => setFilters({ verification })} />
        <div className="ml-auto flex gap-2"><ExportButton type="offers" params={{ placementYear }} /><Button icon={Plus} onClick={() => setDialog({ type: 'form' })}>Add offer</Button></div>
      </FilterBar>
      <DataTable
        caption="Student offers" columns={columns} rows={data?.items} loading={fetching} error={error} onRetry={reload} sort={filters.sort} onSort={(sort) => setFilters({ sort })}
        empty={<EmptyState title="No offers found">Add an offer, or change the filters.</EmptyState>}
        footer={<Pagination pagination={data?.pagination} noun="offer" onPage={(page) => setFilters({ page })} />}
      />
      {dialog?.type === 'form' && <OfferForm offer={dialog.offer} onClose={() => setDialog(null)} onSaved={reload} />}
      {dialog?.type === 'delete' && (
        <ConfirmDialog title="Delete this offer?" confirmLabel="Delete offer" onClose={() => setDialog(null)} onConfirm={async () => { await api.delete(`/student-offers/${dialog.offer._id}`); toast.success('Offer deleted'); reload(); }}>
          {dialog.offer.studentId?.name} at {dialog.offer.companyId?.name}. If the student turned it down, set the status to Declined instead so the record is kept.
        </ConfirmDialog>
      )}
    </>
  );
}
