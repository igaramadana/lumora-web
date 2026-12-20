import { Component, lazy, Suspense, useEffect, type ComponentType, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from './stores/useAuthStore';
import { ToastViewport } from './components/ui/Primitives';
import { SmoothScrollProvider } from './components/layout/SmoothScrollProvider';
import { LandingPage } from './pages/LandingPage';

function lazyWithRetry<T extends ComponentType<Record<string, never>>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    const storageKey = 'lumora_chunk_reloaded';
    try {
      const mod = await factory();
      window.sessionStorage.removeItem(storageKey);
      return mod;
    } catch (err) {
      const alreadyReloaded = window.sessionStorage.getItem(storageKey) === '1';
      if (!alreadyReloaded) {
        window.sessionStorage.setItem(storageKey, '1');
        window.location.reload();
        return new Promise<never>(() => {});
      }
      throw err;
    }
  });
}

class RouteErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected error while loading page.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-center text-white">
          <p className="text-base font-semibold">Page failed to load after an update</p>
          <p className="mt-2 max-w-md text-xs text-white/60">{this.state.message}</p>
          <button
            type="button"
            onClick={() => {
              window.sessionStorage.removeItem('lumora_chunk_reloaded');
              window.location.reload();
            }}
            className="lumora-liquid-button mt-5 cursor-pointer px-5 py-2 text-xs"
          >
            <span className="relative z-10">Reload Page</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const DonationPage = lazyWithRetry(() =>
  import('./pages/DonationPage').then((m) => ({ default: m.DonationPage }))
);
const LeaderboardPage = lazyWithRetry(() =>
  import('./pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage }))
);
const PatchNotesPage = lazyWithRetry(() =>
  import('./pages/PatchNotesPage').then((m) => ({ default: m.PatchNotesPage }))
);
const IdeasPage = lazyWithRetry(() =>
  import('./pages/IdeasPage').then((m) => ({ default: m.IdeasPage }))
);
const LoginPage = lazyWithRetry(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const ReportsDeskPage = lazyWithRetry(() =>
  import('./pages/panel/ReportsDeskPage').then((m) => ({ default: m.ReportsDeskPage }))
);
const MyShiftPage = lazyWithRetry(() =>
  import('./pages/panel/MyShiftPage').then((m) => ({ default: m.MyShiftPage }))
);
const StaffLeaderboardPage = lazyWithRetry(() =>
  import('./pages/panel/StaffLeaderboardPage').then((m) => ({ default: m.StaffLeaderboardPage }))
);
const DevWorkspacePage = lazyWithRetry(() =>
  import('./pages/panel/DevWorkspacePage').then((m) => ({ default: m.DevWorkspacePage }))
);
const StaffKpiPage = lazyWithRetry(() =>
  import('./pages/panel/StaffKpiPage').then((m) => ({ default: m.StaffKpiPage }))
);
const CmsLandingPage = lazyWithRetry(() =>
  import('./pages/panel/CmsLandingPage').then((m) => ({ default: m.CmsLandingPage }))
);
const DonationAdminPage = lazyWithRetry(() =>
  import('./pages/panel/DonationAdminPage').then((m) => ({ default: m.DonationAdminPage }))
);
const PatchNotesAdminPage = lazyWithRetry(() =>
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

  useEffect(() => {
    const onPreloadError = () => {
      const storageKey = 'lumora_chunk_reloaded';
      if (window.sessionStorage.getItem(storageKey) !== '1') {
        window.sessionStorage.setItem(storageKey, '1');
        window.location.reload();
      }
    };
    window.addEventListener('vite:preloadError', onPreloadError);
    return () => window.removeEventListener('vite:preloadError', onPreloadError);
  }, []);

  return (
    <BrowserRouter>
      <SmoothScrollProvider>
        <RouteErrorBoundary>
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
        </RouteErrorBoundary>
      </SmoothScrollProvider>
      <ToastViewport />
    </BrowserRouter>
  );
}
