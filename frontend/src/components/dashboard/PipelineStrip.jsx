import { Link } from 'react-router-dom';
import { plural } from '../../utils/format.js';
import { StatusBadge } from '../common/StatusBadge.jsx';

const FILL = {
  Upcoming: '#c9ccda',
  'Registration Open': '#7db0ea',
  'In Progress': '#4f46e5',
  'Results Pending': '#e0a02b',
  Completed: '#1f9d61',
  Cancelled: '#d9635c',
};

/** Where every drive of the season stands. Each status links to the filtered tracker. */
export function PipelineStrip({ distribution, total, seasonLabel }) {
  return (
    <section className="panel p-5" aria-labelledby="pipeline-title">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="pipeline-title" className="font-bold">Where recruitment stands</h2>
        <p className="text-sm text-ink-2">{plural(total, 'drive')} in {seasonLabel}</p>
      </div>
      {total > 0 && (
        <div className="mb-4 flex h-4 gap-0.5 overflow-hidden rounded-md" aria-hidden>
          {distribution.filter((d) => d.count).map((d) => <div key={d.status} title={`${d.status}: ${d.count}`} style={{ flexGrow: d.count, background: FILL[d.status] }} />)}
        </div>
      )}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {distribution.map((d) => (
          <li key={d.status}>
            <Link to={`/recruitment?status=${encodeURIComponent(d.status)}`} className="block rounded-lg px-2 py-2 hover:bg-canvas">
              <span className="block text-xl font-bold">{d.count}</span>
              <span className="mt-1 block"><StatusBadge status={d.status} /></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
