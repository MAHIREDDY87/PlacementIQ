import {
  BarChart3, BookOpen, Briefcase, Building2, CalendarDays, CalendarRange, CircleUser, FileUser, FolderOpen, GraduationCap, History, LayoutDashboard, ListChecks, LogOut,
  Megaphone, Menu, PanelLeftClose, PanelLeftOpen, Route, ScrollText, ShieldCheck, Tags, Trophy, X,
} from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { Avatar } from '../components/common/Avatar.jsx';
import { Button, IconButton } from '../components/common/Button.jsx';
import { Skeleton } from '../components/common/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { errorMessage } from '../services/api.js';
import { Brand } from './Brand.jsx';

// Groups of [path, label, icon, who sees it]. Without the last one, everybody does.
const NAV = [
  [
    ['/dashboard', 'Dashboard', LayoutDashboard],
    ['/openings', 'Openings', Briefcase],
    ['/journey', 'My Journey', Route, 'student'],
    ['/documents', 'My Documents', FolderOpen, 'student'],
    ['/marks', 'My Marks', FileUser, 'student'],
    ['/planner', 'Planner', CalendarDays],
    ['/bulletin', 'Bulletin', Megaphone],
    ['/diaries', 'Round Diaries', BookOpen],
  ],
  [
    ['/companies', 'Companies', Building2],
    ['/recruitment', 'Recruitment Tracker', ListChecks],
    ['/role-analytics', 'Role Analytics', BarChart3],
    ['/roles', 'Role Names', Tags, 'admin'],
  ],
  [
    ['/results', 'Placement Results', Trophy],
    ['/departments', 'Department Analytics', GraduationCap],
    ['/same-period', 'Same Period', CalendarRange],
    ['/history', 'Placement History', History],
    ['/official-results', 'Official Results', ScrollText],
  ],
];
const COLLAPSED = 'placementiq.sidebar-collapsed';

function NavItem({ to, label, icon: Icon, collapsed, count = 0 }) {
  return (
    <NavLink
      to={to} title={collapsed ? label : undefined} aria-label={count ? `${label}, ${count} new` : label}
      className={({ isActive }) => `relative flex h-9 shrink-0 items-center gap-3 rounded-lg px-3 font-medium ${collapsed ? 'justify-center' : ''} ${isActive ? 'bg-brand-soft font-semibold text-brand' : 'text-ink-2 hover:bg-line/60 hover:text-ink'}`}
    >
      <Icon className="size-[18px] shrink-0" aria-hidden />
      {!collapsed && label}
      {count > 0 && <span aria-hidden className={`rounded-full bg-brand text-xs font-bold text-white ${collapsed ? 'absolute top-1 right-2 size-2' : 'ml-auto px-2 py-0.5'}`}>{!collapsed && count}</span>}
    </NavLink>
  );
}

/** `children` is the button that collapses or closes the sidebar. It always stays at the top. */
function Sidebar({ collapsed, unread, children }) {
  const { user, isAdmin, logout } = useAuth();
  const signOut = () => logout().catch((e) => toast.error(errorMessage(e)));
  return (
    <div className="flex h-full flex-col gap-1 overflow-y-auto p-3">
      <div className={`mb-3 flex shrink-0 items-center ${collapsed ? 'flex-col-reverse gap-2' : 'h-10 justify-between pl-2'}`}>
        <Brand compact={collapsed} />
        {children}
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5">
        {NAV.map((group, i) => (
          <div key={group[0][0]} className={`flex flex-col gap-0.5 ${i ? 'mt-2 border-t border-line pt-2' : ''}`}>
            {group.filter(([, , , role]) => !role || role === user.role).map(([to, label, icon]) => <NavItem key={to} {...{ to, label, icon, collapsed }} count={to === '/bulletin' ? unread : 0} />)}
          </div>
        ))}
        <div className="mt-auto flex flex-col gap-0.5 border-t border-line pt-2">
          {isAdmin && <NavItem to="/admin" label="Admin Panel" icon={ShieldCheck} collapsed={collapsed} />}
          <NavItem to="/profile" label="Profile" icon={CircleUser} collapsed={collapsed} />
          <button type="button" onClick={signOut} title={collapsed ? 'Logout' : undefined} aria-label="Logout" className={`flex h-9 shrink-0 items-center gap-3 rounded-lg px-3 font-medium text-ink-2 hover:bg-line/60 hover:text-ink ${collapsed ? 'justify-center' : ''}`}>
            <LogOut className="size-[18px] shrink-0" aria-hidden />
            {!collapsed && 'Logout'}
          </button>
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
  const { data: bulletin, reload: recount } = useApi('/bulletins/unread');
  const unread = pathname === '/bulletin' ? 0 : bulletin?.unread ?? 0;

  useEffect(() => localStorage.setItem(COLLAPSED, collapsed ? '1' : '0'), [collapsed]);
  useEffect(() => {
    setDrawer(false);
    window.scrollTo(0, 0);
    recount();
  }, [pathname, recount]);
  useEffect(() => {
    if (!drawer) return undefined;
    const onKey = (e) => e.key === 'Escape' && setDrawer(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer]);

  return (
    <div className="min-h-dvh lg:flex">
      <a href="#content" className="sr-only z-50 rounded-lg bg-brand px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <aside className={`sticky top-0 hidden h-dvh shrink-0 border-r border-line bg-surface transition-[width] lg:block print:hidden ${collapsed ? 'w-[4.25rem]' : 'w-60'}`}>
        <Sidebar collapsed={collapsed} unread={unread}>
          <IconButton label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} icon={collapsed ? PanelLeftOpen : PanelLeftClose} onClick={() => setCollapsed((v) => !v)} />
        </Sidebar>
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-ink/45" onClick={() => setDrawer(false)} />
          <div className="relative h-full w-72 max-w-[85vw] bg-surface shadow-pop">
            <Sidebar collapsed={false} unread={unread}><IconButton label="Close menu" icon={X} onClick={() => setDrawer(false)} autoFocus /></Sidebar>
          </div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface px-4 sm:px-8 print:hidden">
          <IconButton label="Open menu" icon={Menu} className="lg:hidden" onClick={() => setDrawer(true)} />
          <SeasonPicker />
          <span className="hidden min-w-0 truncate border-l border-line pl-4 text-sm text-ink-2 md:block" title={user.college.name}>{user.college.name}</span>
          <NavLink to="/profile" className="ml-auto flex shrink-0 items-center gap-2.5 rounded-lg px-2 py-1 hover:bg-canvas" aria-label={`Profile of ${user.name}`}>
            <span className="hidden max-w-48 min-w-0 text-right sm:block">
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="block text-sm text-ink-3">{user.role === 'admin' ? 'Placement admin' : 'Student'}</span>
            </span>
            <Avatar id={user.id} name={user.name} photoAt={user.photoAt} />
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
