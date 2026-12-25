import { dateTime } from '../../utils/format.js';

const isLink = (v) => /^https?:\/\//.test(v ?? '');

/** The rounds in order, with the student's own progress when `application` is given. */
export function RoundTimeline({ rounds, application }) {
  return (
    <ol className="relative space-y-5 border-l-2 border-line pl-6">
      {rounds.map((r, i) => {
        const mine = application?.rounds.find((x) => x.roundId === r._id);
        const current = application?.currentRound === r._id && application.stage === 'In rounds';
        const state = mine?.outcome ?? (current ? 'You are here' : null);
        const dot = mine?.outcome === 'Cleared' ? 'bg-good text-white' : mine?.outcome ? 'bg-bad text-white' : current ? 'bg-brand text-white' : 'bg-surface text-ink-2 ring-2 ring-line-strong ring-inset';
        return (
          <li key={r._id} className="relative">
            <span aria-hidden className={`absolute top-0 -left-[2.32rem] grid size-6 place-items-center rounded-full text-xs font-bold ${dot}`}>{i + 1}</span>
            <p className="font-semibold">{r.name}{state && <span className={`ml-2 text-sm ${mine?.outcome === 'Cleared' ? 'text-good' : mine?.outcome ? 'text-bad' : 'text-brand'}`}>{state}</span>}{mine?.attendance === 'Absent' && <span className="ml-2 text-sm text-bad">Marked absent</span>}</p>
            <p className="text-sm text-ink-2">{[r.name, 'Other'].includes(r.kind) ? '' : `${r.kind}. `}{r.startsAt ? dateTime(r.startsAt) : 'Date to be announced'}{r.venue && `, ${r.venue}`}</p>
            {isLink(r.link) && <a href={r.link} target="_blank" rel="noreferrer" className="text-sm font-semibold text-brand hover:underline">Join</a>}
            {r.instructions && <p className="mt-1 text-sm whitespace-pre-line text-ink-2">{r.instructions}</p>}
          </li>
        );
      })}
    </ol>
  );
}
