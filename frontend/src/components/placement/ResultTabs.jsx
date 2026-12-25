import { TabLinks } from '../common/Page.jsx';

export const ResultTabs = () => (
  <TabLinks label="Placement results" tabs={[{ to: '/results', label: 'Overall', end: true }, { to: '/results/companies', label: 'By company' }]} />
);
