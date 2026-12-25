import { BadgeCheck } from 'lucide-react';
import { PageHeader } from '../components/common/Page.jsx';
import { Loadable } from '../components/common/States.jsx';
import { CourseCard } from '../components/files/CourseCard.jsx';
import { EducationGaps, PreviousEducations } from '../components/files/Educations.jsx';
import { RequiredNote } from '../components/files/FileSection.jsx';
import { useApi } from '../hooks/useApi.js';
import { date } from '../utils/format.js';

export default function Marks() {
  const marks = useApi('/marks/mine');
  const files = useApi('/documents/mine');
  const changed = () => { files.reload(); marks.reload(); };
  return (
    <>
      <PageHeader title="My Marks" description="Your marks and marksheets. Only you and your placement cell can see them." />
      <RequiredNote />
      <Loadable query={marks}>
        {(m) => (
          <div className="space-y-5">
            {m.hold && <p role="alert" className="rounded-lg bg-bad-soft px-4 py-3 text-bad"><strong>You cannot apply at the moment.</strong> {m.hold}</p>}
            <p className="flex items-center gap-2 text-ink-2">
              {m.verifiedAt ? <><BadgeCheck className="size-5 shrink-0 text-good" aria-hidden />Checked by the placement cell on {date(m.verifiedAt)}. Changing a mark or a marksheet asks them to check again.</> : 'Not checked by the placement cell yet. You can still apply.'}
            </p>
            <Loadable query={files}>
              {({ items }) => (
                <div className="space-y-5">
                  <CourseCard marks={m} files={items.filter((f) => f.kind === 'btech')} onChanged={changed} />
                  <PreviousEducations marks={m} files={items} onChanged={changed} />
                  <EducationGaps gaps={m.gaps} onChanged={changed} />
                </div>
              )}
            </Loadable>
          </div>
        )}
      </Loadable>
    </>
  );
}
