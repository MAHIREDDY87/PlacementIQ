import { Outlet } from 'react-router-dom';
import { PageHeader, TabLinks } from '../../components/common/Page.jsx';

const TABS = [['results', 'Results'], ['offers', 'Student offers'], ['seasons', 'Seasons'], ['submissions', 'Submissions'], ['users', 'Accounts'], ['audit', 'Audit history']];

export default function AdminLayout() {
  return (
    <>
      <PageHeader title="Admin Panel" description="Companies and job roles are managed on their own pages. Everything else is here." />
      <TabLinks label="Admin sections" tabs={TABS.map(([path, label]) => ({ to: `/admin/${path}`, label }))} />
      <Outlet />
    </>
  );
}
