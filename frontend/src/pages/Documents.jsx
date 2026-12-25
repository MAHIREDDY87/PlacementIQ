import { FileSection, RequiredNote } from '../components/files/FileSection.jsx';
import { PageHeader } from '../components/common/Page.jsx';
import { Loadable } from '../components/common/States.jsx';
import { useApi } from '../hooks/useApi.js';

const SECTIONS = [
  { kind: 'resume', title: 'Resume', max: 5, required: true, withPrimary: true, uploadLabel: 'Upload resume', removeNote: 'Applications you already sent with this resume keep their copy.' },
  { kind: 'internship', title: 'Internships (optional)', max: 10 },
  { kind: 'project', title: 'Projects (optional)', max: 10 },
];

export default function Documents() {
  const query = useApi('/documents/mine');
  return (
    <>
      <PageHeader title="My Documents" description="Your resumes, internships and projects. Only you and your placement cell can open them." />
      <RequiredNote />
      <Loadable query={query}>
        {({ items }) => <div className="space-y-5">{SECTIONS.map((s) => <FileSection key={s.kind} {...s} files={items.filter((f) => f.kind === s.kind)} onChanged={query.reload} />)}</div>}
      </Loadable>
    </>
  );
}
