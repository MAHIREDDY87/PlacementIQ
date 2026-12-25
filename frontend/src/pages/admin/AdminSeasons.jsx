import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button, IconButton } from '../../components/common/Button.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import { EmptyState } from '../../components/common/States.jsx';
import { SeasonForm } from '../../components/placement/SeasonForm.jsx';
import { useSeason } from '../../context/SeasonContext.jsx';
import { api } from '../../services/api.js';
import { date, number } from '../../utils/format.js';

export default function AdminSeasons() {
  const { seasons, loading, error, reload, meta } = useSeason();
  const [dialog, setDialog] = useState(null);
  const columns = [
    { key: 'name', header: 'Season', cell: (s) => <span className="font-semibold">{s.name}{s.isActive && <span className="ml-2 rounded-md bg-good-soft px-2 py-0.5 text-sm font-medium text-good">Current</span>}</span> },
    { key: 'dates', header: 'Dates', cell: (s) => `${date(s.startDate)} to ${date(s.endDate)}` },
    {
      key: 'eligible', header: 'Eligible students', align: 'right',
      cell: (s) => (meta && s.eligibleStudents.length === meta.departments.length ? number(s.eligibleStudents.reduce((n, e) => n + e.count, 0)) : <span className="text-warn">{s.eligibleStudents.length ? 'Incomplete' : 'Not recorded'}</span>),
    },
    {
      key: 'actions', header: <span className="sr-only">Actions</span>, className: 'whitespace-nowrap text-right',
      cell: (s) => <><IconButton label={`Edit ${s.name}`} icon={Pencil} onClick={() => setDialog({ type: 'form', season: s })} /><IconButton label={`Delete ${s.name}`} icon={Trash2} onClick={() => setDialog({ type: 'delete', season: s })} /></>,
    },
  ];
  return (
    <>
      <div className="mb-4 flex justify-end"><Button icon={Plus} disabled={!meta} onClick={() => setDialog({ type: 'form' })}>Add season</Button></div>
      <DataTable caption="Placement seasons" columns={columns} rows={loading ? undefined : seasons} loading={loading} error={error} onRetry={reload} empty={<EmptyState title="No seasons yet">Add a season before adding companies.</EmptyState>} />
      {dialog?.type === 'form' && <SeasonForm season={dialog.season} onClose={() => setDialog(null)} onSaved={reload} />}
      {dialog?.type === 'delete' && (
        <ConfirmDialog title={`Delete ${dialog.season.name}?`} confirmLabel="Delete season" onClose={() => setDialog(null)} onConfirm={async () => { await api.delete(`/seasons/${dialog.season._id}`); toast.success('Season deleted'); reload(); }}>
          Only a season without companies can be deleted.
        </ConfirmDialog>
      )}
    </>
  );
}
