import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from './stores/useAuthStore';
import { ToastViewport } from './components/ui/Primitives';
import { SmoothScrollProvider } from './components/layout/SmoothScrollProvider';
import { LandingPage } from './pages/LandingPage';

const DonationPage = lazy(() =>
  import('./pages/DonationPage').then((m) => ({ default: m.DonationPage }))
);
const LeaderboardPage = lazy(() =>
  import('./pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage }))
);
const PatchNotesPage = lazy(() =>
  import('./pages/PatchNotesPage').then((m) => ({ default: m.PatchNotesPage }))
);
const IdeasPage = lazy(() =>
  import('./pages/IdeasPage').then((m) => ({ default: m.IdeasPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const ReportsDeskPage = lazy(() =>
  import('./pages/panel/ReportsDeskPage').then((m) => ({ default: m.ReportsDeskPage }))
);
const MyShiftPage = lazy(() =>
  import('./pages/panel/MyShiftPage').then((m) => ({ default: m.MyShiftPage }))
);
const StaffLeaderboardPage = lazy(() =>
  import('./pages/panel/StaffLeaderboardPage').then((m) => ({ default: m.StaffLeaderboardPage }))
);
const DevWorkspacePage = lazy(() =>
  import('./pages/panel/DevWorkspacePage').then((m) => ({ default: m.DevWorkspacePage }))
);
const StaffKpiPage = lazy(() =>
  import('./pages/panel/StaffKpiPage').then((m) => ({ default: m.StaffKpiPage }))
);
const CmsLandingPage = lazy(() =>
  import('./pages/panel/CmsLandingPage').then((m) => ({ default: m.CmsLandingPage }))
);
const DonationAdminPage = lazy(() =>
  import('./pages/panel/DonationAdminPage').then((m) => ({ default: m.DonationAdminPage }))
);
const PatchNotesAdminPage = lazy(() =>
  import('./pages/panel/PatchNotesAdminPage').then((m) => ({ default: m.PatchNotesAdminPage }))
);

function RouteFallback() {
  return (
    <div
      role="status"
      aria-label="Loading page"
      className="flex min-h-screen items-center justify-center bg-black text-sm text-white/60"
    >
      Loading page...
    </div>
  );
}

function RequireStaff({ children }: { children: ReactNode }) {
  const { user, initialized } = useAuthStore();
  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-sm text-white/60">
        Verifying Discord session...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.accessTier === 'player') {
    return <Navigate to="/ideas" replace />;
  }
  if (user.accessTier === 'donation_handler') {
    return <Navigate to="/panel/admin/donation" replace />;
  }
  return <>{children}</>;
}

function RequireCmsAccess({ children }: { children: ReactNode }) {
  const { user, initialized } = useAuthStore();
  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-sm text-white/60">
        Verifying CMS permissions...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.accessTier === 'player') return <Navigate to="/ideas" replace />;
  if (user.accessTier !== 'superadmin' && user.accessTier !== 'donation_handler') {
    return <Navigate to="/panel/reports" replace />;
  }
  return <>{children}</>;
}

function RequireSuperadmin({ children }: { children: ReactNode }) {
  const { user, initialized } = useAuthStore();
  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-sm text-white/60">
        Verifying Superadmin permissions...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.accessTier === 'player') return <Navigate to="/ideas" replace />;
  if (user.accessTier === 'donation_handler') {
    return <Navigate to="/panel/admin/donation" replace />;
  }
  if (user.accessTier !== 'superadmin') return <Navigate to="/panel/reports" replace />;
  return <>{children}</>;
}

function PanelIndexRedirect() {
  const { user, initialized } = useAuthStore();
  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-sm text-white/60">
        Verifying Discord session...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.accessTier === 'player') return <Navigate to="/ideas" replace />;
  if (user.accessTier === 'donation_handler') {
    return <Navigate to="/panel/admin/donation" replace />;
  }
  return <Navigate to="/panel/reports" replace />;
}

export default function App() {
  const fetchMe = useAuthStore((s) => s.fetchMe);

  useEffect(() => {
    void fetchMe();
  }, [fetchMe]);

  return (
    <BrowserRouter>
      <SmoothScrollProvider>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/leaderboard" element={<LeaderboardPage />} />
            <Route path="/patch-notes" element={<PatchNotesPage />} />
            <Route path="/ideas" element={<IdeasPage />} />
            <Route path="/donation" element={<DonationPage />} />
            <Route path="/login" element={<LoginPage />} />

            <Route path="/panel" element={<PanelIndexRedirect />} />
            <Route
              path="/panel/reports"
              element={
                <RequireStaff>
                  <ReportsDeskPage />
                </RequireStaff>
              }
            />
            <Route
              path="/panel/dev-workspace"
              element={
                <RequireStaff>
                  <DevWorkspacePage />
                </RequireStaff>
              }
            />
            <Route
              path="/panel/leaderboard"
              element={
                <RequireStaff>
                  <StaffLeaderboardPage />
                </RequireStaff>
              }
            />
            <Route
              path="/panel/my-shift"
              element={
                <RequireStaff>
                  <MyShiftPage />
                </RequireStaff>
              }
            />

            <Route
              path="/panel/admin/staff-kpi"
              element={
                <RequireSuperadmin>
                  <StaffKpiPage />
                </RequireSuperadmin>
              }
            />
            <Route
              path="/panel/admin/patch-notes"
              element={
                <RequireSuperadmin>
                  <PatchNotesAdminPage />
                </RequireSuperadmin>
              }
            />
            <Route
              path="/panel/admin/cms"
              element={
                <RequireCmsAccess>
                  <CmsLandingPage />
                </RequireCmsAccess>
              }
            />
            <Route
              path="/panel/admin/donation"
              element={
                <RequireCmsAccess>
                  <DonationAdminPage />
                </RequireCmsAccess>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </SmoothScrollProvider>
      <ToastViewport />
    </BrowserRouter>
  );
}
