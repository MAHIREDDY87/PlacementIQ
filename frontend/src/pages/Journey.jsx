import { Route } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { PageHeader, Panel, StatGroup } from '../components/common/Page.jsx';
import { EmptyState, Loadable } from '../components/common/States.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { RoundTimeline } from '../components/openings/RoundTimeline.jsx';
import { useApi } from '../hooks/useApi.js';
import { date, lpa, number } from '../utils/format.js';

export default function Journey() {
  const query = useApi('/openings/journey');
  return (
    <>
      <PageHeader title="My Journey" description="Every opening you applied to and the round you are in. Offers are on your profile." />
      <Loadable query={query}>
        {({ items }) => {
          const count = (...stages) => number(items.filter((a) => stages.includes(a.stage)).length);
          if (!items.length) return <div className="panel"><EmptyState icon={Route} title="No applications yet" action={<Button to="/openings?show=eligible">See openings I am eligible for</Button>}>Openings you apply to are followed here, round by round.</EmptyState></div>;
          return (
            <div className="space-y-5">
              <StatGroup columns="sm:grid-cols-4" items={[
                { label: 'Applied', value: number(items.length) }, { label: 'In progress', value: count('Applied', 'In rounds') },
                { label: 'Selected', value: count('Selected') }, { label: 'Not selected', value: count('Not selected') },
              ]} />
              {items.map((a) => (
                <Panel key={a._id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-bold"><Link to={`/openings/${a.openingId}`} className="hover:text-brand hover:underline">{a.opening?.originalJobTitle}</Link></h2>
                      <p className="text-sm text-ink-2">{a.company?.name}, applied {date(a.createdAt)}{a.opening?.package != null && `, ${lpa(a.opening.package)}`}</p>
                    </div>
                    <StatusBadge status={a.stage} />
                  </div>
                  {a.stage !== 'Withdrawn' && a.opening?.rounds.length > 0 && <div className="mt-5 pl-1"><RoundTimeline rounds={a.opening.rounds} application={a} /></div>}
                </Panel>
              ))}
            </div>
          );
        }}
      </Loadable>
    </>
  );
}
