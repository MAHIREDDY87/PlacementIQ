import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, IconButton } from '../components/common/Button.jsx';
import { PageHeader, Panel } from '../components/common/Page.jsx';
import { EmptyState, Loadable } from '../components/common/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { saveFile } from '../services/api.js';
import { toIcs } from '../utils/ics.js';

const KINDS = { Visit: ['Company visit', 'bg-info-soft text-info'], Deadline: ['Last day to apply', 'bg-warn-soft text-warn'], Round: ['Round', 'bg-brand-soft text-brand'] };
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const key = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
/** All-day items are stored as UTC days. Rounds have a time, shown in the reader's own zone. */
const dayOf = (e) => {
  const at = new Date(e.at);
  return e.allDay ? key(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()) : key(at.getFullYear(), at.getMonth(), at.getDate());
};
const time = (e) => (e.allDay ? '' : new Date(e.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }));
const linkOf = (e) => (e.openingId ? `/openings/${e.openingId}` : `/companies/${e.companyId}`);
const longDay = (k) => new Date(`${k}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

function Month({ events }) {
  const now = new Date();
  const today = key(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Map.groupBy ? Map.groupBy(events, dayOf) : events.reduce((m, e) => m.set(dayOf(e), [...(m.get(dayOf(e)) ?? []), e]), new Map());
  const next = [...days.keys()].sort().find((d) => d >= today) ?? [...days.keys()].sort().at(-1) ?? today;
  const [month, setMonth] = useState(() => [Number(next.slice(0, 4)), Number(next.slice(5, 7)) - 1]);
  const [selected, setSelected] = useState(next);
  const [y, m] = month;
  const move = (by) => { const d = new Date(y, m + by, 1); setMonth([d.getFullYear(), d.getMonth()]); };
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  const total = new Date(y, m + 1, 0).getDate();
  const chosen = days.get(selected) ?? [];
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
      <Panel title={new Date(y, m, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} actions={<span className="flex gap-1"><IconButton label="Previous month" icon={ChevronLeft} onClick={() => move(-1)} /><IconButton label="Next month" icon={ChevronRight} onClick={() => move(1)} /></span>}>
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-line bg-line">
          {WEEKDAYS.map((d) => <span key={d} className="bg-surface py-2 text-center text-sm font-semibold text-ink-3">{d}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} className="bg-canvas" />)}
          {Array.from({ length: total }, (_, i) => {
            const k = key(y, m, i + 1);
            const list = days.get(k) ?? [];
            return (
              <button key={k} type="button" onClick={() => setSelected(k)} aria-pressed={k === selected} aria-label={`${longDay(k)}, ${list.length || 'no'} ${list.length === 1 ? 'event' : 'events'}`} className={`flex min-h-16 flex-col gap-1 bg-surface p-1.5 text-left align-top hover:bg-canvas sm:min-h-24 ${k === selected ? 'ring-2 ring-brand ring-inset' : ''}`}>
                <span className={`grid size-6 place-items-center rounded-full text-sm ${k === today ? 'bg-brand font-bold text-white' : ''}`}>{i + 1}</span>
                {list.slice(0, 2).map((e) => <span key={e.id} className={`w-full truncate rounded px-1 text-xs font-medium ${KINDS[e.kind][1]}`}>{e.title}</span>)}
                {list.length > 2 && <span className="text-xs text-ink-3">{list.length - 2} more</span>}
              </button>
            );
          })}
          {Array.from({ length: (7 - ((lead + total) % 7)) % 7 }, (_, i) => <span key={`e${i}`} className="bg-canvas" />)}
        </div>
      </Panel>
      <Panel title={longDay(selected)}>
        {chosen.length ? (
          <ul className="space-y-4">
            {chosen.map((e) => (
              <li key={e.id}>
                <span className={`rounded px-1.5 py-0.5 text-sm font-medium ${KINDS[e.kind][1]}`}>{KINDS[e.kind][0]}{!e.allDay && `, ${time(e)}`}</span>
                <Link to={linkOf(e)} className="mt-1 block font-semibold hover:text-brand hover:underline">{e.title}</Link>
                {e.venue && <span className="block text-sm text-ink-2">{e.venue}</span>}
                {e.link && <a href={e.link} target="_blank" rel="noreferrer" className="text-sm font-semibold text-brand hover:underline">Join</a>}
              </li>
            ))}
          </ul>
        ) : <p className="text-ink-2">Nothing on this day.</p>}
      </Panel>
    </div>
  );
}

export default function Planner() {
  const { placementYear, seasonLabel, loading } = useSeason();
  const { isAdmin } = useAuth();
  const query = useApi(loading ? null : '/openings/planner', { placementYear });
  const items = query.data?.items ?? [];
  return (
    <>
      <PageHeader title="Planner" description={isAdmin ? `Visits, deadlines and rounds in ${seasonLabel}.` : `Visits, deadlines and your own rounds in ${seasonLabel}.`}>
        {items.length > 0 && <Button variant="secondary" icon={CalendarPlus} onClick={() => saveFile(new Blob([toIcs(items)], { type: 'text/calendar' }), 'placementiq-planner.ics')}>Add to my calendar</Button>}
      </PageHeader>
      <Loadable query={query}>
        {() => (items.length ? <Month key={placementYear} events={items} /> : <div className="panel"><EmptyState icon={CalendarDays} title={`Nothing planned in ${seasonLabel}`}>Company visits, deadlines and rounds appear here once they are added.</EmptyState></div>)}
      </Loadable>
    </>
  );
}
