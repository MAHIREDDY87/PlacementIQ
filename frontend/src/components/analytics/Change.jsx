import { TrendingDown, TrendingUp } from 'lucide-react';
import { number } from '../../utils/format.js';

/** `running` seasons are incomplete, so a lower total is not shown as a decline. */
export function Change({ from, to, points, running }) {
  if (from === null || to === null || from === undefined) return <span className="text-ink-3">–</span>;
  const diff = Math.round((to - from) * 10) / 10;
  if (!diff) return <span className="text-ink-2">No change</span>;
  const Icon = diff > 0 ? TrendingUp : TrendingDown;
  return <span className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${running ? 'text-ink-2' : diff > 0 ? 'text-good' : 'text-bad'}`}>{!running && <Icon className="size-4" aria-hidden />}{diff > 0 ? '+' : '−'}{number(Math.abs(diff))}{points && ' points'}</span>;
}
