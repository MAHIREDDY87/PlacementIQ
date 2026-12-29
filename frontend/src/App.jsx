import { lazy } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { SeasonProvider } from './context/SeasonContext.jsx';
import { AppLayout, FullPageError } from './layouts/AppLayout.jsx';
import { AuthLayout } from './layouts/AuthLayout.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import Login from './pages/Login.jsx';
import NotFound from './pages/NotFound.jsx';
import Register from './pages/Register.jsx';

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Openings = lazy(() => import('./pages/Openings.jsx'));
const OpeningDetail = lazy(() => import('./pages/OpeningDetail.jsx'));
const Journey = lazy(() => import('./pages/Journey.jsx'));
const Documents = lazy(() => import('./pages/Documents.jsx'));
const Marks = lazy(() => import('./pages/Marks.jsx'));
const Planner = lazy(() => import('./pages/Planner.jsx'));
const Bulletin = lazy(() => import('./pages/Bulletin.jsx'));
const Diaries = lazy(() => import('./pages/Diaries.jsx'));
const Companies = lazy(() => import('./pages/Companies.jsx'));
const CompanyDetail = lazy(() => import('./pages/CompanyDetail.jsx'));
const JobRoles = lazy(() => import('./pages/JobRoles.jsx'));
const RoleAnalytics = lazy(() => import('./pages/RoleAnalytics.jsx'));
const Recruitment = lazy(() => import('./pages/Recruitment.jsx'));
const OverallResults = lazy(() => import('./pages/OverallResults.jsx'));
const CompanyResults = lazy(() => import('./pages/CompanyResults.jsx'));
const Departments = lazy(() => import('./pages/Departments.jsx'));
const PlacementHistory = lazy(() => import('./pages/PlacementHistory.jsx'));
const OfficialResults = lazy(() => import('./pages/OfficialResults.jsx'));
const Months = lazy(() => import('./pages/insights/Months.jsx'));
const Compare = lazy(() => import('./pages/insights/Compare.jsx'));
const Timeline = lazy(() => import('./pages/insights/Timeline.jsx'));
const Progress = lazy(() => import('./pages/insights/Progress.jsx'));
const Categories = lazy(() => import('./pages/insights/Categories.jsx'));
const Opportunity = lazy(() => import('./pages/insights/Opportunity.jsx'));
const SamePeriod = lazy(() => import('./pages/insights/SamePeriod.jsx'));
const Records = lazy(() => import('./pages/insights/Records.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout.jsx'));
const AdminResults = lazy(() => import('./pages/admin/AdminResults.jsx'));
const ResultEditor = lazy(() => import('./pages/admin/ResultEditor.jsx'));
const AdminOffers = lazy(() => import('./pages/admin/AdminOffers.jsx'));
const AdminSeasons = lazy(() => import('./pages/admin/AdminSeasons.jsx'));
const AdminSubmissions = lazy(() => import('./pages/admin/AdminSubmissions.jsx'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers.jsx'));
const AdminImport = lazy(() => import('./pages/admin/AdminImport.jsx'));
const AdminColleges = lazy(() => import('./pages/admin/AdminColleges.jsx'));
const AdminStudents = lazy(() => import('./pages/admin/AdminStudents.jsx'));
const RoundBoard = lazy(() => import('./pages/admin/RoundBoard.jsx'));
const AdminData = lazy(() => import('./pages/admin/AdminData.jsx'));
const AdminAudit = lazy(() => import('./pages/admin/AdminAudit.jsx'));

const homeFor = (user) => (user.role === 'admin' ? '/admin' : '/dashboard');

/** Page access here is for convenience only. The API checks every request itself. */
function RequireUser() {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  // Another college means other data everywhere, so the pages start afresh.
  return <SeasonProvider key={`${user.id}|${user.college.id}`}><AppLayout /></SeasonProvider>;
}
function RequireAdmin() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Outlet /> : <Navigate to="/dashboard" replace />;
}
function RequireStudent() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Navigate to="/openings" replace /> : <Outlet />;
}
function RequirePlatformAdmin() {
  const { user } = useAuth();
  return user.isPlatformAdmin ? <Outlet /> : <Navigate to="/admin" replace />;
}
function GuestOnly() {
  const { user } = useAuth();
  const { state } = useLocation();
  return user ? <Navigate to={state?.from ?? homeFor(user)} replace /> : <AuthLayout />;
}

export default function App() {
  const { user, unreachable, retry } = useAuth();
  if (unreachable) return <FullPageError onRetry={retry} />;
  if (user === undefined) return <div className="grid min-h-dvh place-content-center text-ink-2" role="status">Loading PlacementIQ…</div>;
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/register" element={<Register />} />
      </Route>
      <Route element={<RequireUser />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/openings" element={<Openings />} />
        <Route path="/openings/:id" element={<OpeningDetail />} />
        <Route element={<RequireStudent />}>
          <Route path="/journey" element={<Journey />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/marks" element={<Marks />} />
          <Route path="/career-card" element={<Navigate to="/marks" replace />} />
        </Route>
        <Route path="/planner" element={<Planner />} />
        <Route path="/bulletin" element={<Bulletin />} />
        <Route path="/diaries" element={<Diaries />} />
        <Route path="/companies" element={<Companies />} />
        <Route path="/companies/:id" element={<CompanyDetail />} />
        <Route path="/role-analytics" element={<RoleAnalytics />} />
        <Route path="/recruitment" element={<Recruitment />} />
        <Route path="/results" element={<OverallResults />} />
        <Route path="/results/companies" element={<CompanyResults />} />
        <Route path="/departments" element={<Departments />} />
        <Route path="/departments/categories" element={<Categories />} />
        <Route path="/departments/opportunity" element={<Opportunity />} />
        <Route path="/history" element={<PlacementHistory />} />
        <Route path="/history/months" element={<Months />} />
        <Route path="/history/compare" element={<Compare />} />
        <Route path="/history/timeline" element={<Timeline />} />
        <Route path="/history/progress" element={<Progress />} />
        <Route path="/same-period" element={<SamePeriod />} />
        <Route path="/records" element={<Records />} />
        <Route path="/official-results" element={<OfficialResults />} />
        <Route path="/profile" element={<Profile />} />
        <Route element={<RequireAdmin />}>
          <Route path="/roles" element={<JobRoles />} />
          <Route path="/openings/:id/board" element={<RoundBoard />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Navigate to="results" replace />} />
            <Route path="results" element={<AdminResults />} />
            <Route path="offers" element={<AdminOffers />} />
            <Route path="seasons" element={<AdminSeasons />} />
            <Route path="submissions" element={<AdminSubmissions />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="students" element={<AdminStudents />} />
            <Route path="import" element={<AdminImport />} />
            <Route path="data" element={<AdminData />} />
            <Route path="audit" element={<AdminAudit />} />
            <Route element={<RequirePlatformAdmin />}><Route path="colleges" element={<AdminColleges />} /></Route>
          </Route>
          <Route path="/admin/results/:companyId" element={<ResultEditor />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
