import { Link } from 'react-router-dom';
import { FilterSelect } from '../../components/common/Field.jsx';
import { FilterBar, Panel } from '../../components/common/Page.jsx';
import { InsightPage } from '../../components/insights/InsightPage.jsx';
import { Provenance } from '../../components/insights/Provenance.jsx';
import { HistoryTabs } from '../../components/insights/Tabs.jsx';
import { useApi } from '../../hooks/useApi.js';
import { useFilters } from '../../hooks/useFilters.js';
import { useInsightSeason } from '../../hooks/useInsightSeason.js';
import { monthLong, monthName, plural } from '../../utils/format.js';
import { slotOrder } from '../../utils/insights.js';

const KINDS = [
  ['visits', 'Company visits', (n) => plural(n, 'company visit'), 'bg-brand'], ['announced', 'Jobs announced', (n) => `${plural(n, 'job')} announced`, 'bg-[#e8662a]'],
  ['deadlines', 'Last days to apply', (n) => plural(n, 'application deadline'), 'bg-[#c98500]'], ['assessments', 'Assessments', (n) => plural(n, 'assessment'), 'bg-[#0d9488]'],
  ['interviews', 'Interviews', (n) => plural(n, 'interview round'), 'bg-[#d6498a]'], ['selections', 'Selections', null, 'bg-good'], ['results', 'Results published', (n) => `${plural(n, 'result')} published`, 'bg-ink-3'],
];
const linkOf = (e) => (e.openingId ? `/openings/${e.openingId}` : `/companies/${e.companyId}`);
const isEmpty = (m) => !m || KINDS.every(([key]) => !m[key].length);

function Events({ month }) {
  if (!month) return <p className="text-ink-3">Not part of this season.</p>;
  if (isEmpty(month)) return <p className="text-ink-3">{month.state === 'upcoming' ? 'Not reached yet.' : month.figures?.companiesVisited === null ? 'Data unavailable.' : 'Nothing recorded.'}</p>;
  return (
    <ul className="space-y-2">
      {KINDS.filter(([key]) => month[key].length).map(([key, title, count, colour]) => {
        const list = month[key];
        const total = key === 'selections' ? `${plural(list.reduce((n, s) => n + s.count, 0), 'selection')} at ${plural(list.length, 'company', 'companies')}` : count(list.length);
        return (
          <li key={key}>
            <details className="group">
              <summary className="flex cursor-pointer items-center gap-2 rounded-md py-0.5 hover:text-brand"><span className={`size-2.5 rounded-full ${colour}`} aria-hidden /><span className="font-medium">{total}</span><span className="text-sm text-brand group-open:hidden">Show</span></summary>
              <ul aria-label={title} className="mt-1 ml-4.5 space-y-0.5 text-sm">
                {list.map((e, i) => <li key={i}><Link className="hover:text-brand hover:underline" to={linkOf(e)}>{e.name}</Link>{e.count && `, ${e.count} selected`}</li>)}
              </ul>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

export default function Timeline() {
  return (
    <InsightPage title="Placement History" tabs={<HistoryTabs />} url="/insights/timeline" description={(s) => `What happened at your college in each month of ${s}, next to an earlier season.`}>
      {(data, season) => <View data={data} season={season} />}
    </InsightPage>
  );
}

function View({ data, season }) {
  const { seasons } = useInsightSeason();
  const [filters, setFilters] = useFilters({ against: '' });
  const others = seasons.map((s) => s.name).filter((n) => n !== season).sort().reverse();
  const against = others.includes(filters.against) ? filters.against : others.find((n) => n < season) ?? '';
  const other = useApi(against ? '/insights/timeline' : null, { placementYear: against });
  const slots = [...new Set([...data.months, ...(other.data?.months ?? [])].map((m) => m.slot))].sort(slotOrder(data.months[0]?.slot ?? '07'));
  const inSlot = (source, slot) => source?.months.find((m) => m.slot === slot && !isEmpty(m)) ?? source?.months.find((m) => m.slot === slot);
  const then = inSlot(other.data, data.thisSlot);
  const columns = against ? 'md:grid-cols-[8rem_1fr_1fr]' : 'md:grid-cols-[8rem_1fr]';
  return (
    <div className="space-y-5">
      {others.length > 0 && <FilterBar><span className="text-ink-2">{season} next to</span><FilterSelect label="Earlier season" options={others} value={against} onChange={(v) => setFilters({ against: v })} /></FilterBar>}
      {against && (
        <Panel title={`What was happening in ${then ? monthLong(then.month) : monthName(data.thisSlot)}?`} description={`This same month in ${against}`}>
          {other.error ? <p className="text-bad">{other.error}</p> : other.data ? <Events month={then} /> : <p role="status" className="text-ink-3">Loading…</p>}
        </Panel>
      )}
      <section className="panel overflow-hidden" aria-label="Timeline">
        <div className={`hidden gap-6 border-b border-line px-5 py-3 text-sm font-semibold text-ink-2 md:grid ${columns}`}><span>Month</span><span>{season}</span>{against && <span>{against}</span>}</div>
        <ol className="divide-y divide-line">
          {slots.map((slot) => (
            <li key={slot} aria-current={slot === data.thisSlot ? 'date' : undefined} className={`grid gap-x-6 gap-y-3 px-5 py-4 ${columns} ${slot === data.thisSlot ? 'bg-brand-soft/60' : ''}`}>
              <h3 className="font-bold">{monthName(slot)}{slot === data.thisSlot && <span className="block text-sm font-medium text-brand">This month</span>}</h3>
              <div><p className="mb-1 text-sm font-semibold text-ink-3 md:hidden">{season}</p><Events month={inSlot(data, slot)} /></div>
              {against && <div><p className="mb-1 text-sm font-semibold text-ink-3 md:hidden">{against}</p>{other.data ? <Events month={inSlot(other.data, slot)} /> : <span className="text-ink-3">…</span>}</div>}
            </li>
          ))}
        </ol>
      </section>
      <p className="text-sm text-ink-3">Assessments and interviews appear once their time has passed. Jobs added to the records only after the company’s visit are not listed as announced, since the real announcement date is unknown.</p>
      <Provenance data={data.provenance} filters={{ placementYear: season }} />
    </div>
  );
}
