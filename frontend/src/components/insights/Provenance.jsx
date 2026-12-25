import { Link } from 'react-router-dom';
import { dateTime, number, plural } from '../../utils/format.js';
import { recordsLink } from '../../utils/insights.js';
import { Panel } from '../common/Page.jsx';

const PARTS = [['Verified', 'verified', 'bg-good'], ['Pending verification', 'pending', 'bg-[#e0a02b]'], ['Unverified', 'unverified', 'bg-line-strong']];

/** Where the figures on a page came from, how much was checked, and how fresh they are. */
export function Provenance({ data, title = 'Where this data comes from', filters = {} }) {
  if (!data.records && !data.lastUpdated) {
    return <Panel title={title}><p className="text-ink-2">Nothing has been recorded for this selection, so its figures are unavailable rather than zero.</p></Panel>;
  }
  return (
    <Panel title={title} description={data.lastUpdated ? `Last updated ${dateTime(data.lastUpdated)}` : undefined}>
      <div aria-hidden className="mb-3 flex h-2.5 gap-0.5 overflow-hidden rounded-sm">
        {PARTS.filter(([, key]) => data[key]).map(([, key, colour]) => <span key={key} className={colour} style={{ flexGrow: data[key] }} />)}
      </div>
      <ul className="flex flex-wrap gap-x-6 gap-y-1">
        {PARTS.map(([label, key, colour]) => (
          <li key={key} className="flex items-center gap-2">
            <span className={`size-3 rounded-sm ${colour}`} aria-hidden />
            {data[key] ? <Link className="hover:text-brand hover:underline" to={recordsLink({ ...filters, metric: 'companies', verification: label })}><strong>{number(data[key])}</strong> {label.toLowerCase()}</Link> : <span className="text-ink-3">0 {label.toLowerCase()}</span>}
          </li>
        ))}
      </ul>
      <ul className="mt-4 space-y-1 text-sm text-ink-2">
        {data.sources.slice(0, 5).map((s) => (
          <li key={`${s.type}${s.name}${s.url}`}>
            {s.type}{s.name && `: ${s.name}`}, {plural(s.companies, 'company record')}
            {/^https?:\/\//.test(s.url) && <> <a href={s.url} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">Open source</a></>}
          </li>
        ))}
        {data.sources.length > 5 && <li>and {data.sources.length - 5} more sources</li>}
      </ul>
      <p className="mt-3 text-sm text-ink-3">Verified means the placement cell checked the company and its visit date. Selections always come from verified offers or published results.</p>
    </Panel>
  );
}
