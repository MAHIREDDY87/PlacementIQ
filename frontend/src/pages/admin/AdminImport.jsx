import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/common/Button.jsx';
import { FormError, Input, Select, Textarea } from '../../components/common/Field.jsx';
import { Panel } from '../../components/common/Page.jsx';
import { useSeason } from '../../context/SeasonContext.jsx';
import { api, errorMessage } from '../../services/api.js';
import { readCompanySheet } from '../../utils/csv.js';
import { plural } from '../../utils/format.js';

const FIELDS = [
  ['Company', 'Required'],
  ['Visit date', 'Required for a new company. 05/12/2026 or 2026-12-05'],
  ['Status', 'Upcoming, Registration Open, In Progress, Results Pending or Cancelled'],
  ['Job title', 'One row for each opening'],
  ['Role', 'Optional. A name from Role Names, to count differently titled jobs together'],
  ['Package', 'In LPA, numbers only'],
  ['Branches', 'Full names or CSE, ECE, EE, IT, ME, CE, separated by commas. All for everybody'],
  ['CGPA', 'Lowest CGPA allowed'],
  ['10th and 12th', 'Lowest percentages, in two columns'],
  ['Backlogs', 'Active backlogs allowed'],
  ['Deadline', 'Last day to apply'],
  ['Job type', 'Full time, Internship or Internship then full time'],
  ['Skills', 'Separated by commas'],
  ['Description', 'What the job is about'],
  ['Company type', 'Product-based, Service-based, Startup or Other'],
  ['Location', 'Optional'],
];

export default function AdminImport() {
  const { seasons, placementYear } = useSeason();
  const [season, setSeason] = useState('');
  const [source, setSource] = useState({ sourceName: '', sourceUrl: '' });
  const [checked, setChecked] = useState(false);
  const [text, setText] = useState('');
  const [problems, setProblems] = useState(null);
  const [busy, setBusy] = useState(false);
  const target = season || placementYear || seasons[0]?.name || '';
  const sheet = text.trim() ? readCompanySheet(text) : null;
  const update = (value) => {
    setText(value);
    setProblems(null);
  };
  const run = async () => {
    setBusy(true);
    setProblems(null);
    try {
      const { data } = await api.post('/companies/import', { placementYear: target, rows: sheet.rows, ...source, sourceUrl: source.sourceUrl.trim(), verification: checked ? 'Verified' : 'Pending verification' });
      toast.success(`${plural(data.created, 'company', 'companies')} added, ${data.updated} updated, ${plural(data.openings, 'opening')} added, ${data.openingsUpdated} updated`);
      setText('');
    } catch (error) {
      setProblems({ message: errorMessage(error), rows: (error.response?.data?.details ?? []).map?.((d) => d.message).filter((m) => m.startsWith('Row ')) ?? [] });
    } finally {
      setBusy(false);
    }
  };
  if (!seasons.length) return <Panel title="Import companies"><p className="text-ink-2">Add a placement season first, on the Seasons tab.</p></Panel>;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Panel title="Import companies" description="Upload a CSV file, or copy the rows from a spreadsheet and paste them. Import a newer sheet at any time to update statuses, cutoffs and openings. Empty cells never erase saved details.">
        <div className="space-y-4">
          <Select label="Season" options={seasons.map((s) => s.name)} value={target} onChange={(e) => setSeason(e.target.value)} wrapperClass="max-w-48" />
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">CSV file</span>
            <input type="file" accept=".csv,text/csv,text/plain" className="block w-full text-sm text-ink-2 file:mr-3 file:h-10 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-line-strong file:bg-surface file:px-4 file:font-semibold file:text-ink" onChange={async (e) => { const [file] = e.target.files; if (file) update(await file.text()); e.target.value = ''; }} />
          </label>
          <Textarea label="Rows" rows={9} value={text} onChange={(e) => update(e.target.value)} placeholder={'Company,Visit date,Status,Job title,Package,Branches,CGPA,Deadline'} spellCheck={false} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Where the sheet came from" optional placeholder="Placement cell, 4 December" maxLength={200} value={source.sourceName} onChange={(e) => setSource({ ...source, sourceName: e.target.value })} />
            <Input label="Link to it" optional type="url" placeholder="https://" value={source.sourceUrl} onChange={(e) => setSource({ ...source, sourceUrl: e.target.value })} />
          </div>
          <label className="flex items-start gap-2.5">
            <input type="checkbox" className="mt-1 size-4 accent-brand" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            <span>I checked these companies and dates against the source<span className="block text-sm text-ink-3">Otherwise they are marked as pending verification until you check them under Data quality.</span></span>
          </label>
          {sheet?.problem && <FormError>{sheet.problem}</FormError>}
          {sheet && !sheet.problem && <p className="text-ink-2">{plural(sheet.rows.length, 'row')} ready.{sheet.ignored.length > 0 && ` These columns are not used: ${sheet.ignored.join(', ')}.`}</p>}
          {problems && (
            <div role="alert" className="rounded-lg bg-bad-soft px-4 py-3 text-sm text-bad">
              <p className="font-semibold">{problems.message}</p>
              {problems.rows.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5">{problems.rows.map((m) => <li key={m}>{m}</li>)}</ul>}
            </div>
          )}
          <Button onClick={run} loading={busy} disabled={!sheet || Boolean(sheet.problem)}>Import to {target}</Button>
        </div>
      </Panel>
      <Panel title="Columns" description="The first row must be headings, in any order.">
        <dl className="divide-y divide-line">
          {FIELDS.map(([label, help]) => <div key={label} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 py-2"><dt className="font-medium">{label}</dt><dd className="text-ink-2">{help}</dd></div>)}
        </dl>
        <p className="mt-4 text-sm text-ink-2"><strong className="text-ink">Using Superset?</strong> Its terms do not allow copying its content without authorisation. Use a sheet your placement cell exported or agreed to share.</p>
      </Panel>
    </div>
  );
}
