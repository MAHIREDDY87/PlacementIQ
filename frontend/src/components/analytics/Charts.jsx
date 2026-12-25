import { BarChart3, Table2 } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '../common/Button.jsx';
import { Panel } from '../common/Page.jsx';
import { EmptyState } from '../common/States.jsx';

// Checked for colour-vision deficiency and contrast on white, in this order. Do not reorder.
const SERIES = ['#4f46e5', '#e8662a', '#0d9488', '#c98500', '#d6498a'];
const OTHER = '#8a8ea6';
const BAR = SERIES[0];
const GRID = '#e3e5ee';
const AXIS = { tick: { fill: '#535770', fontSize: 13 }, tickLine: false, axisLine: false };
const LABEL = { fill: '#17192e', fontSize: 13, fontWeight: 600 };

/** A chart with a table alternative. table: { headers, rows } */
export function ChartCard({ title, description, table, className, children }) {
  const [asTable, setAsTable] = useState(false);
  const empty = !table.rows.length;
  return (
    <Panel
      title={title} description={description} className={`min-w-0 ${className ?? ''}`}
      actions={!empty && (
        <Button variant="ghost" size="sm" icon={asTable ? BarChart3 : Table2} onClick={() => setAsTable((v) => !v)} aria-label={`Show ${title} as ${asTable ? 'a chart' : 'a table'}`}>
          {asTable ? 'Chart' : 'Table'}
        </Button>
      )}
    >
      {empty ? <EmptyState title="Nothing to show yet" icon={BarChart3}>There is no data for this season.</EmptyState> : asTable ? <PlainTable caption={title} {...table} /> : children}
    </Panel>
  );
}

export function PlainTable({ caption, headers, rows }) {
  return (
    <div className="max-h-96 overflow-auto">
      <table className="w-full text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-sm text-ink-2">
            {headers.map((h, i) => <th key={h} scope="col" className={`py-2 pr-3 font-semibold ${i ? 'text-right' : ''}`}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]} className="border-b border-line last:border-0">
              {row.map((value, i) => <td key={headers[i]} className={`py-2 pr-3 ${i ? 'text-right tabular-nums' : ''}`}>{value}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ChartTooltip({ active, payload, format, unit, nameKey }) {
  if (!active || !payload?.length) return null;
  const { value, payload: row } = payload[0];
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-pop">
      <p className="text-ink-2">{row[nameKey]}</p>
      <p className="font-bold">{format(value)}{unit && <span className="font-normal text-ink-2"> {unit}</span>}</p>
    </div>
  );
}
const plain = (v) => v;

/** Ranked horizontal bars with the value at the end of each bar. */
export function RankedBars({ data, nameKey, valueKey, unit, format = plain, onSelect, labelWidth = 170 }) {
  return (
    <ResponsiveContainer width="100%" height={data.length * 34 + 8}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }} barCategoryGap={8}>
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis type="category" dataKey={nameKey} width={labelWidth} interval={0} {...AXIS} tick={{ ...AXIS.tick, width: labelWidth - 8 }} tickFormatter={(v) => (v.length > 36 ? `${v.slice(0, 35)}…` : v)} />
        <Tooltip cursor={{ fill: '#f5f6fa' }} content={<ChartTooltip format={format} unit={unit} nameKey={nameKey} />} />
        <Bar dataKey={valueKey} fill={BAR} radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false} onClick={onSelect && ((entry) => onSelect(entry.payload ?? entry))} cursor={onSelect ? 'pointer' : undefined}>
          <LabelList dataKey={valueKey} position="right" formatter={format} style={LABEL} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Columns({ data, nameKey, valueKey, unit, format = plain, height = 240, labels = true, highlight, onSelect }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 22, right: 4, bottom: 0, left: 4 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey={nameKey} {...AXIS} axisLine={{ stroke: '#c9ccda' }} />
        <YAxis hide domain={[0, 'dataMax']} />
        <Tooltip cursor={{ fill: '#f5f6fa' }} content={<ChartTooltip format={format} unit={unit} nameKey={nameKey} />} />
        <Bar dataKey={valueKey} fill={BAR} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} onClick={onSelect && ((entry) => onSelect(entry.payload ?? entry))} cursor={onSelect ? 'pointer' : undefined}>
          {highlight && data.map((d) => <Cell key={d[nameKey]} fill={d[nameKey] === highlight ? BAR : '#a9a5f0'} />)}
          {labels && <LabelList dataKey={valueKey} position="top" formatter={format} style={LABEL} />}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

const Legend = ({ series }) => (
  <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
    {series.map((s, i) => <li key={s.key} className="flex items-center gap-2"><span className="size-3 rounded-sm" style={{ background: SERIES[i] }} aria-hidden />{s.label}</li>)}
  </ul>
);

function SeriesTooltip({ active, payload, label, format }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-pop">
      <p className="text-ink-2">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2"><span className="size-2.5 rounded-sm" style={{ background: p.color }} aria-hidden />{p.name}<strong className="ml-auto pl-3">{format(p.value)}</strong></p>
      ))}
    </div>
  );
}

/** Two to four series side by side, or stacked when they are parts of one total. series: [{ key, label }] */
export function GroupedColumns({ data, nameKey, series, format = plain, height = 240, stacked = false, labels = !stacked, onSelect }) {
  return (
    <>
      <Legend series={series} />
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 22, right: 4, bottom: 0, left: 4 }} barGap={2} onClick={onSelect && ((state) => { const row = data[Number(state?.activeTooltipIndex)]; if (row) onSelect(row); })} style={onSelect ? { cursor: 'pointer' } : undefined}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey={nameKey} {...AXIS} axisLine={{ stroke: '#c9ccda' }} />
          <YAxis hide />
          <Tooltip cursor={{ fill: '#f5f6fa' }} content={<SeriesTooltip format={format} />} />
          {series.map((s, i) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={SERIES[i]} stackId={stacked ? 'all' : undefined} stroke={stacked ? '#fff' : undefined} strokeWidth={stacked ? 1 : 0} radius={stacked ? 0 : [4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}>
              {labels && <LabelList dataKey={s.key} position="top" formatter={format} style={LABEL} />}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </>
  );
}

/** Lines over the months of a season. A gap means there is no figure, never zero. */
export function TrendLines({ data, nameKey, series, format = plain, height = 260 }) {
  return (
    <>
      <Legend series={series} />
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey={nameKey} {...AXIS} axisLine={{ stroke: '#c9ccda' }} padding={{ left: 12, right: 12 }} />
          <YAxis {...AXIS} width={44} allowDecimals={false} />
          <Tooltip content={<SeriesTooltip format={format} />} />
          {series.map((s, i) => <Line key={s.key} dataKey={s.key} name={s.label} stroke={SERIES[i]} strokeWidth={2} dot={{ r: 4, fill: SERIES[i], strokeWidth: 0 }} activeDot={{ r: 6, stroke: '#fff', strokeWidth: 2 }} connectNulls={false} isAnimationActive={false} />)}
        </LineChart>
      </ResponsiveContainer>
    </>
  );
}

/** Top five slices plus "Other roles"; the legend carries names and values, so colour is never alone. */
export function Donut({ data, nameKey, valueKey, unit }) {
  const total = data.reduce((n, d) => n + d[valueKey], 0);
  const rest = data.slice(5).reduce((n, d) => n + d[valueKey], 0);
  const slices = data.slice(0, 5).map((d, i) => ({ name: d[nameKey], value: d[valueKey], fill: SERIES[i] }));
  if (rest) slices.push({ name: 'Other roles', value: rest, fill: OTHER });
  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="relative size-48 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="100%" stroke="#fff" strokeWidth={2} startAngle={90} endAngle={-270} isAnimationActive={false} />
            <Tooltip content={<ChartTooltip format={plain} unit={unit} nameKey="name" />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="text-2xl font-bold">{total}</span>
          <span className="text-sm text-ink-2">{unit}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-2">
        {slices.map((s) => (
          <li key={s.name} className="flex items-center gap-2.5">
            <span className="size-3 shrink-0 rounded-sm" style={{ background: s.fill }} aria-hidden />
            <span className="min-w-0 flex-1 truncate" title={s.name}>{s.name}</span>
            <span className="font-semibold tabular-nums">{s.value}</span>
            <span className="w-11 text-right text-sm text-ink-3 tabular-nums">{Math.round((s.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One small chart per measure. Different units never share an axis. */
export function SeasonComparison({ seasons, metrics, current }) {
  return (
    <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map(({ key, label, format = plain }) => {
        const known = seasons.filter((s) => s[key] !== null);
        const missing = seasons.length - known.length;
        return (
          <figure key={key} className="min-w-0">
            <figcaption className="text-sm font-semibold text-ink-2">{label}</figcaption>
            {known.length ? <Columns data={known} nameKey="season" valueKey={key} format={format} height={170} highlight={current || undefined} /> : <p className="py-14 text-center text-sm text-ink-3">Not available</p>}
            {missing > 0 && known.length > 0 && <p className="text-sm text-ink-3">{missing} season without data</p>}
          </figure>
        );
      })}
    </div>
  );
}
