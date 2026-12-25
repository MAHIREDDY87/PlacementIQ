import { TabLinks } from '../common/Page.jsx';

const HISTORY = [
  { to: '/history', label: 'Seasons', end: true }, { to: '/history/months', label: 'Month by month' }, { to: '/history/compare', label: 'Compare' },
  { to: '/history/timeline', label: 'Timeline' }, { to: '/history/progress', label: 'Season progress' },
];
const DEPARTMENTS = [
  { to: '/departments', label: 'Departments', end: true }, { to: '/departments/categories', label: 'Circuital and non-circuital' }, { to: '/departments/opportunity', label: 'Opportunity index' },
];

export const HistoryTabs = () => <TabLinks label="Placement history sections" tabs={HISTORY} />;
export const DepartmentTabs = () => <TabLinks label="Department sections" tabs={DEPARTMENTS} />;
