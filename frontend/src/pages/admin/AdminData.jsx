import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/common/Button.jsx';
import { DataTable, Pagination } from '../../components/common/DataTable.jsx';
import { CheckboxGroup, FilterSelect, FormError } from '../../components/common/Field.jsx';
import { ConfirmDialog } from '../../components/common/Modal.jsx';
import { Panel } from '../../components/common/Page.jsx';
import { EmptyState, Loadable } from '../../components/common/States.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { CompanyCell } from '../../components/companies/CompanyCell.jsx';
import { departmentOptions } from '../../components/companies/options.js';
import { Provenance } from '../../components/insights/Provenance.jsx';
import { useSeason } from '../../context/SeasonContext.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useInsightSeason } from '../../hooks/useInsightSeason.js';
import { api, errorMessage } from '../../services/api.js';
import { date, monthLong } from '../../utils/format.js';

export default function AdminData() {
  const { season, loading } = useInsightSeason();
  const months = useApi(season ? '/insights/monthly' : null, { placementYear: season });
  if (!season && !loading) return <div className="space-y-5"><Panel title="Data quality"><p className="text-ink-2">Add a placement season first, on the Seasons tab.</p></Panel><Grouping /></div>;
  return (
    <div className="space-y-5">
      <Loadable query={months}>
        {(data) => (
          <div className="grid items-start gap-5 xl:grid-cols-2">
            <Provenance title={`Records of ${season}`} data={data.provenance} filters={{ placementYear: season }} />
            <Closing season={season} months={data.months} onClosed={months.reload} />
          </div>
        )}
      </Loadable>
      {season && <Unchecked key={season} season={season} onChecked={months.reload} />}
      <Grouping />
    </div>
  );
}

function Closing({ season, months, onClosed }) {
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(null);
  const finished = months.filter((m) => m.state === 'finished');
  const open = finished.filter((m) => !m.closed);
  const close = async (body) => {
    const { data } = await api.post('/insights/close', { placementYear: season, ...body });
    toast.success(data.closed.length === 1 ? `${monthLong(data.closed[0])} closed` : `${data.closed.length} months closed`);
    onClosed();
  };
  const closeAll = async () => {
    setBusy(true);
    try { await close({}); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Panel title="Closed months" description="Closing keeps a month’s figures as they are today. If a record changes later, students see both the old and the new figure." actions={open.length > 0 && <Button size="sm" loading={busy} onClick={closeAll}>Close {open.length === 1 ? monthLong(open[0].month) : `${open.length} finished months`}</Button>}>
      {finished.length ? (
        <ul className="divide-y divide-line">
          {finished.map((m) => (
            <li key={m.month} className="flex min-h-11 items-center justify-between gap-3 py-1.5">
              <span className="font-medium">{monthLong(m.month)}</span>
              <span className="flex items-center gap-3 text-sm text-ink-2">
                {!m.closed ? 'Not closed' : m.closed.changes.length ? <span className="font-medium text-warn">{m.closed.changes.length} changed since {date(m.closed.at)}</span> : `Closed ${date(m.closed.at)}`}
                {m.closed?.changes.length > 0 && <Button size="sm" variant="secondary" onClick={() => setAgain(m.month)}>Close again</Button>}
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="text-ink-2">No month of this season has finished yet.</p>}
      {again && (
        <ConfirmDialog title={`Close ${monthLong(again)} again?`} variant="primary" confirmLabel="Close month" reasonLabel="Reason" onClose={() => setAgain(null)} onConfirm={(reason) => close({ month: again, reason })}>
          Today’s figures replace the ones kept earlier. The old ones stay in the audit history.
        </ConfirmDialog>
      )}
    </Panel>
  );
}

function Unchecked({ season, onChecked }) {
  const [verification, setVerification] = useState('Pending verification');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const { data, error, loading, reload } = useApi('/insights/records', { metric: 'companies', placementYear: season, verification, page, limit: 10 });
  const verify = async (company) => {
    setBusy(company._id);
    try {
      await api.put(`/companies/${company._id}`, { verification: 'Verified' });
      toast.success(`${company.name} marked as verified`);
      reload();
      onChecked();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy('');
    }
  };
  return (
    <section className="space-y-3" aria-labelledby="unchecked-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="unchecked-title" className="font-bold">Companies to check against their source</h2>
        <FilterSelect label="Verification" options={['Pending verification', 'Unverified']} value={verification} onChange={(v) => { setVerification(v); setPage(1); }} />
      </div>
      <DataTable
        caption="Companies to check" rows={data?.items} loading={loading} error={error} onRetry={reload} empty={<EmptyState title="Nothing left to check here" />}
        columns={[
          { key: 'c', header: 'Company', cell: (c) => <CompanyCell id={c._id} name={c.name} logo={c.logo} detail={date(c.visitDate)} /> },
          { key: 's', header: 'Source', className: 'min-w-40', cell: (c) => `${c.source.type}${c.source.name ? `: ${c.source.name}` : ''}` },
          { key: 'v', header: 'Record', cell: (c) => <StatusBadge status={c.verification} /> },
          { key: 'a', header: <span className="sr-only">Action</span>, align: 'right', cell: (c) => <Button size="sm" variant="secondary" loading={busy === c._id} aria-label={`Mark ${c.name} as verified`} onClick={() => verify(c)}>Mark as verified</Button> },
        ]}
        footer={<Pagination pagination={data?.pagination} noun="company" onPage={setPage} />}
      />
    </section>
  );
}

function Grouping() {
  const query = useApi('/insights/grouping');
  return <Loadable query={query}>{(data) => <GroupingForm key={JSON.stringify(data)} data={data} onSaved={query.reload} />}</Loadable>;
}

function GroupingForm({ data, onSaved }) {
  const { meta } = useSeason();
  const [circuital, setCircuital] = useState(data.circuital);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (value) => {
    setBusy(true);
    setError('');
    try {
      await api.put('/insights/grouping', { circuital: value });
      toast.success('Department groups saved');
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel title="Circuital departments" description="Everything not ticked counts as non-circuital. Changing this recounts every season.">
      <div className="space-y-4">
        <CheckboxGroup label="Departments your college calls circuital" options={departmentOptions(meta)} value={circuital} onChange={setCircuital} />
        <FormError>{error}</FormError>
        <div className="flex flex-wrap gap-3">
          <Button loading={busy} onClick={() => save(circuital)}>Save groups</Button>
          {!data.isDefault && <Button variant="secondary" disabled={busy} onClick={() => save(null)}>Use the usual list</Button>}
        </div>
      </div>
    </Panel>
  );
}
