import { Outlet } from 'react-router-dom';
import { PageHeader, TabLinks } from '../../components/common/Page.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

const TABS = [['results', 'Results'], ['offers', 'Student offers'], ['students', 'Student files'], ['seasons', 'Seasons'], ['import', 'Import'], ['data', 'Data quality'], ['submissions', 'Submissions'], ['users', 'Accounts'], ['audit', 'Audit history']];

export default function AdminLayout() {
  const { user } = useAuth();
  const tabs = user.isPlatformAdmin ? [...TABS, ['colleges', 'Colleges']] : TABS;
  return (
    <>
      <PageHeader title="Admin Panel" description={`Managing ${user.college.name}. Companies, openings and the bulletin have their own pages.`} />
      <TabLinks label="Admin sections" tabs={tabs.map(([path, label]) => ({ to: `/admin/${path}`, label }))} />
      <Outlet />
    </>
  );
}
