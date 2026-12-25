import { Outlet } from 'react-router-dom';
import { Brand } from './Brand.jsx';

const STEPS = [
  ['Company arrives', 'See who is visiting and when'],
  ['Roles announced', 'Check eligibility, package and location'],
  ['Recruitment runs', 'Follow each drive from registration to results'],
  ['Results published', 'Verified selections, salaries and placement figures'],
];

export function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <main className="flex flex-col bg-surface px-6 py-8 sm:px-12">
        <Brand />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10"><Outlet /></div>
      </main>
      <aside className="hidden flex-col justify-center bg-brand-dark px-16 text-white lg:flex">
        <h2 className="max-w-md text-3xl leading-tight font-bold">Every campus drive, from first visit to final result.</h2>
        <ol className="mt-10 max-w-md">
          {STEPS.map(([title, detail], i) => (
            <li key={title} className="relative flex gap-4 pb-7 last:pb-0">
              {i < STEPS.length - 1 && <span aria-hidden className="absolute top-4 left-[5px] h-full w-0.5 bg-white/25" />}
              <span aria-hidden className={`relative mt-1.5 size-3 shrink-0 rounded-full ${i === STEPS.length - 1 ? 'bg-[#6ee7a8]' : 'bg-white'}`} />
              <span><span className="block font-semibold">{title}</span><span className="block text-white/75">{detail}</span></span>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
