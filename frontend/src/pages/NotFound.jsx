import { Compass } from 'lucide-react';
import { Button } from '../components/common/Button.jsx';
import { EmptyState } from '../components/common/States.jsx';
import { usePageTitle } from '../hooks/usePageTitle.js';

export default function NotFound() {
  usePageTitle('Page not found');
  return <div className="panel"><EmptyState icon={Compass} title="This page does not exist" action={<Button to="/dashboard">Go to the dashboard</Button>}>The link may be old, or the address may be mistyped.</EmptyState></div>;
}
