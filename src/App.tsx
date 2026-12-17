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
const StaffKpiPage = lazy(() =>
  import('./pages/panel/StaffKpiPage').then((m) => ({ default: m.StaffKpiPage }))
);
const CmsLandingPage = lazy(() =>
  import('./pages/panel/CmsLandingPage').then((m) => ({ default: m.CmsLandingPage }))
);
const DonationAdminPage = lazy(() =>
  import('./pages/panel/DonationAdminPage').then((m) => ({ default: m.DonationAdminPage }))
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
  if (user.accessTier !== 'superadmin') return <Navigate to="/panel/reports" replace />;
  return <>{children}</>;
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
            <Route path="/donation" element={<DonationPage />} />
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/panel"
              element={
                <RequireStaff>
                  <Navigate to="/panel/reports" replace />
                </RequireStaff>
              }
            />
            <Route
              path="/panel/reports"
              element={
                <RequireStaff>
                  <ReportsDeskPage />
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
              path="/panel/admin/cms"
              element={
                <RequireSuperadmin>
                  <CmsLandingPage />
                </RequireSuperadmin>
              }
            />
            <Route
              path="/panel/admin/donation"
              element={
                <RequireSuperadmin>
                  <DonationAdminPage />
                </RequireSuperadmin>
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
