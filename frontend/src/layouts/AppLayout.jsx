import {
  BarChart3, Briefcase, Building2, CircleUser, GraduationCap, History, LayoutDashboard, ListChecks, LogOut, Menu,
  PanelLeftClose, PanelLeftOpen, ScrollText, ShieldCheck, Trophy, X,
} from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { Button, IconButton } from '../components/common/Button.jsx';
import { Skeleton } from '../components/common/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { errorMessage } from '../services/api.js';
import { Brand } from './Brand.jsx';

const NAV = [
  ['/dashboard', 'Dashboard', LayoutDashboard],
  ['/companies', 'Companies', Building2],
  ['/roles', 'Job Roles', Briefcase],
  ['/role-analytics', 'Role Analytics', BarChart3],
  ['/recruitment', 'Recruitment Tracker', ListChecks],
  ['/results', 'Placement Results', Trophy],
  ['/departments', 'Department Analytics', GraduationCap],
  ['/history', 'Placement History', History],
  ['/official-results', 'Official Results', ScrollText],
];
const COLLAPSED = 'placementiq.sidebar-collapsed';

function NavItem({ to, label, icon: Icon, collapsed }) {
  return (
    <NavLink
      to={to} title={collapsed ? label : undefined} aria-label={label}
      className={({ isActive }) => `flex h-10 items-center gap-3 rounded-lg px-3 font-medium ${collapsed ? 'justify-center' : ''} ${isActive ? 'bg-brand-soft font-semibold text-brand' : 'text-ink-2 hover:bg-line/60 hover:text-ink'}`}
    >
      <Icon className="size-[18px] shrink-0" aria-hidden />
      {!collapsed && label}
    </NavLink>
  );
}

function Sidebar({ collapsed, children }) {
  const { isAdmin, logout } = useAuth();
  const signOut = () => logout().catch((e) => toast.error(errorMessage(e)));
  return (
    <div className="flex h-full flex-col gap-1 overflow-y-auto p-3">
      <div className={`mb-3 flex h-10 items-center ${collapsed ? 'justify-center' : 'justify-between pl-2'}`}>
        <Brand compact={collapsed} />
        {!collapsed && children}
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5">
        {NAV.map(([to, label, icon]) => <NavItem key={to} {...{ to, label, icon, collapsed }} />)}
        <div className="mt-auto flex flex-col gap-0.5 border-t border-line pt-3">
          {isAdmin && <NavItem to="/admin" label="Admin Panel" icon={ShieldCheck} collapsed={collapsed} />}
          <NavItem to="/profile" label="Profile" icon={CircleUser} collapsed={collapsed} />
          <button type="button" onClick={signOut} title={collapsed ? 'Logout' : undefined} aria-label="Logout" className={`flex h-10 items-center gap-3 rounded-lg px-3 font-medium text-ink-2 hover:bg-line/60 hover:text-ink ${collapsed ? 'justify-center' : ''}`}>
            <LogOut className="size-[18px] shrink-0" aria-hidden />
            {!collapsed && 'Logout'}
          </button>
          {collapsed && children}
        </div>
      </nav>
    </div>
  );
}

function SeasonPicker() {
  const { seasons, selected, select, loading } = useSeason();
  if (loading) return <Skeleton className="h-10 w-40" />;
  if (!seasons.length) return <span className="text-sm text-ink-3">No placement seasons yet</span>;
  return (
    <label className="flex items-center gap-2 text-sm text-ink-2">
      <span className="hidden sm:inline">Season</span>
      <select aria-label="Placement season" className="control w-auto pr-8 font-semibold" value={selected} onChange={(e) => select(e.target.value)}>
        {seasons.map((s) => <option key={s._id} value={s.name}>{s.name}{s.isActive ? ' (current)' : ''}</option>)}
        <option value="all">All seasons</option>
      </select>
    </label>
  );
}

export function AppLayout() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED) === '1');
  const [drawer, setDrawer] = useState(false);

  useEffect(() => localStorage.setItem(COLLAPSED, collapsed ? '1' : '0'), [collapsed]);
  useEffect(() => {
    setDrawer(false);
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    if (!drawer) return undefined;
    const onKey = (e) => e.key === 'Escape' && setDrawer(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer]);

  return (
    <div className="min-h-dvh lg:flex">
      <a href="#content" className="sr-only z-50 rounded-lg bg-brand px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <aside className={`sticky top-0 hidden h-dvh shrink-0 border-r border-line bg-surface transition-[width] lg:block ${collapsed ? 'w-[4.25rem]' : 'w-60'}`}>
        <Sidebar collapsed={collapsed}>
          <IconButton label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} icon={collapsed ? PanelLeftOpen : PanelLeftClose} onClick={() => setCollapsed((v) => !v)} className={collapsed ? 'mx-auto' : ''} />
        </Sidebar>
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-ink/45" onClick={() => setDrawer(false)} />
          <div className="relative h-full w-72 max-w-[85vw] bg-surface shadow-pop">
            <Sidebar collapsed={false}><IconButton label="Close menu" icon={X} onClick={() => setDrawer(false)} autoFocus /></Sidebar>
          </div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface px-4 sm:px-8">
          <IconButton label="Open menu" icon={Menu} className="lg:hidden" onClick={() => setDrawer(true)} />
          <SeasonPicker />
          <span className="hidden min-w-0 truncate border-l border-line pl-4 text-sm text-ink-2 md:block" title={user.college.name}>{user.college.name}</span>
          <NavLink to="/profile" className="ml-auto flex shrink-0 items-center gap-2.5 rounded-lg px-2 py-1 hover:bg-canvas" aria-label={`Profile of ${user.name}`}>
            <span className="hidden max-w-48 min-w-0 text-right sm:block">
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="block text-sm text-ink-3">{user.role === 'admin' ? 'Placement admin' : 'Student'}</span>
            </span>
            <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-brand font-bold text-white">{user.name.charAt(0).toUpperCase()}</span>
          </NavLink>
        </header>
        {user.college.isDemo && (
          <p className="border-b border-[#f0dca8] bg-warn-soft px-4 py-2 text-sm text-warn sm:px-8">
            <strong>Demo data.</strong> These companies, students and figures are fictional, not real placement results.
          </p>
        )}
        <main id="content" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-7 outline-none sm:px-8">
          <Suspense fallback={<Skeleton className="h-72" />}><Outlet /></Suspense>
        </main>
      </div>
    </div>
  );
}

export function FullPageError({ onRetry }) {
  return (
    <main className="grid min-h-dvh place-content-center gap-3 p-6 text-center">
      <h1 className="text-xl font-bold">The server cannot be reached</h1>
      <p className="text-ink-2">Check your connection, or try again in a minute.</p>
      <Button className="mx-auto" onClick={onRetry}>Try again</Button>
    </main>
  );
}
