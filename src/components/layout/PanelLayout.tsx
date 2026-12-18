import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Car,
  Clock,
  ExternalLink,
  FileEdit,
  KanbanSquare,
  LogOut,
  Menu,
  MessageSquare,
  Newspaper,
  Trophy,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import { useReportStore } from '../../stores/useReportStore';
import { RoleBadge } from '../ui/Primitives';
import { cn } from '../../lib/cn';

export function PanelLayout({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const { bridgeConnected, playerCount, connectRealtime } = useReportStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const isSuperadmin = user?.accessTier === 'superadmin';
  const isDonationHandler = user?.accessTier === 'donation_handler';
  const canManageCms = isSuperadmin || isDonationHandler;
  const canOperateStaff = isSuperadmin || user?.accessTier === 'staff';

  useEffect(() => {
    if (!canOperateStaff) return;
    const disconnect = connectRealtime();
    return disconnect;
  }, [canOperateStaff, connectRealtime]);

  const staffNav = [
    { to: '/panel/reports', label: 'Live Report Desk', icon: MessageSquare },
    { to: '/panel/dev-workspace', label: 'Dev Board & Requests', icon: KanbanSquare },
    { to: '/panel/leaderboard', label: 'Staff Leaderboard', icon: Trophy },
    { to: '/panel/my-shift', label: 'My Shifts & Sessions', icon: Clock },
  ];

  const cmsNav = [
    { to: '/panel/admin/cms', label: 'Landing Page CMS', icon: FileEdit },
    { to: '/panel/admin/donation', label: 'Donation CMS & Orders', icon: Car },
  ];

  const superadminOnlyNav = [
    { to: '/panel/admin/staff-kpi', label: 'Staff Monitoring & KPI', icon: BarChart3 },
    { to: '/panel/admin/patch-notes', label: 'Patch Notes & Discord', icon: Newspaper },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="flex items-center justify-between px-2 py-1">
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src="/brandlogo/logo_lumora_violet.svg"
              alt="Lumora"
              className="h-7 w-auto"
            />
            <div>
              <span className="block text-sm font-semibold tracking-tight text-white">
                Lumora Portal
              </span>
              <span className="block font-mono text-[11px] text-white/50">
                {isSuperadmin
                  ? 'Superadmin'
                  : isDonationHandler
                    ? 'Donation Handler'
                    : 'Staff Console'}
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {canOperateStaff ? (
          <div className="mt-4 rounded-xl border border-white/10 bg-[#0F0F0F] px-3 py-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-white/60">FiveM Bridge</span>
              {bridgeConnected ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-300">
                  <Wifi className="h-3.5 w-3.5" />
                  Live
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-white/50">
                  <WifiOff className="h-3.5 w-3.5" />
                  Offline
                </span>
              )}
            </div>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-white/75">
              {bridgeConnected ? `${playerCount} players online in-game` : 'Direct MySQL fallback active'}
            </p>
          </div>
        ) : null}

        <nav aria-label="Staff panel navigation" className="mt-6 space-y-5">
          {canOperateStaff ? (
            <div>
              <p className="px-2.5 text-[11px] font-semibold text-white/45">Staff Operations</p>
              <div className="mt-2 space-y-1">
                {staffNav.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                        isActive
                          ? 'border border-violet-400/25 bg-violet-500/15 text-white'
                          : 'text-white/70 hover:bg-white/6 hover:text-white'
                      )
                    }
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ) : null}

          {canManageCms ? (
            <div>
              <p className="px-2.5 text-[11px] font-semibold text-white/45">
                {isSuperadmin ? 'Superadmin Management' : 'CMS & Donation Management'}
              </p>
              <div className="mt-2 space-y-1">
                {[...(isSuperadmin ? superadminOnlyNav : []), ...cmsNav].map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                        isActive
                          ? 'border border-violet-400/25 bg-violet-500/15 text-white'
                          : 'text-white/70 hover:bg-white/6 hover:text-white'
                      )
                    }
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ) : null}
        </nav>
      </div>

      <div className="space-y-3 border-t border-white/10 pt-4">
        <Link
          to="/"
          className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-medium text-white/75 hover:bg-white/8 hover:text-white"
        >
          <span>View Public Website</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>

        {user ? (
          <div className="rounded-xl border border-white/10 bg-[#0F0F0F] p-3">
            <div className="flex items-center gap-2.5">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.globalName || user.username}
                  className="h-9 w-9 rounded-full object-cover"
                />
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">
                  {user.globalName || user.username}
                </p>
                <div className="mt-0.5">
                  <RoleBadge role={user.staffRole} />
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 py-1.5 text-xs font-medium text-white/75 hover:bg-rose-500/15 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#060608] text-white">
      <aside className="hidden w-64 shrink-0 border-r border-white/10 bg-[#060608] lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">{navContent}</div>
      </aside>

      {sidebarOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 border-r border-white/12 bg-[#060608]">
            {navContent}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col bg-[#0B0B0F]">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B0B0F]/90 px-4 py-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open panel navigation"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-white lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold tracking-tight text-white sm:text-xl">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="truncate text-xs text-white/60 sm:text-sm">{subtitle}</p>
                ) : null}
              </div>
            </div>
            {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
