import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Award,
  Clock,
  Medal,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { PanelLayout } from '../../components/layout/PanelLayout';
import {
  GlassButton,
  RoleBadge,
  SpecularCard,
  StatusBadge,
} from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import { gsap, useGSAP } from '../../lib/gsap';
import { cn } from '../../lib/cn';
import type { StaffLeaderboardResponse, StaffRole } from '../../types/lumora';

const PERIODS = [
  { days: 7, label: '7 Days' },
  { days: 30, label: '30 Days' },
  { days: 90, label: '90 Days' },
  { days: 0, label: 'All Time' },
];

const SORT_OPTIONS: Array<{ id: 'kpi' | 'hours' | 'reports'; label: string }> = [
  { id: 'kpi', label: 'KPI Score' },
  { id: 'hours', label: 'Duty Hours' },
  { id: 'reports', label: 'Reports Resolved' },
];

export function StaffLeaderboardPage() {
  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.push);
  const rootRef = useRef<HTMLDivElement>(null);

  const [days, setDays] = useState(30);
  const [sortBy, setSortBy] = useState<'kpi' | 'hours' | 'reports'>('kpi');
  const [roleFilter, setRoleFilter] = useState<'all' | StaffRole>('all');
  const [data, setData] = useState<StaffLeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiRequest<StaffLeaderboardResponse>(
        `/api/staff/leaderboard?days=${days}&sort=${sortBy}`
      );
      setData(res);
    } catch (err) {
      const msg = (err as Error).message || 'Unknown error while loading Staff Leaderboard.';
      setLoadError(msg);
      pushToast({
        tone: 'error',
        title: 'Failed to load Staff Leaderboard',
        description: msg,
      });
    } finally {
      setLoading(false);
    }
  }, [days, sortBy, pushToast]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  useGSAP(
    () => {
      if (!data) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.staff-lb-podium', {
          y: 18,
          autoAlpha: 0,
          duration: 0.45,
          stagger: 0.07,
          ease: 'power2.out',
          clearProps: 'transform,opacity,visibility',
        });
      });
      return () => mm.revert();
    },
    { scope: rootRef, dependencies: [Boolean(data), sortBy, days, roleFilter], revertOnUpdate: true }
  );

  const filteredEntries = (data?.entries || []).filter(
    (e) => roleFilter === 'all' || e.staffRole === roleFilter
  );
  const top3 = filteredEntries.slice(0, 3);
  const isSuperadmin = user?.accessTier === 'superadmin';

  return (
    <PanelLayout
      title="Staff Leaderboard"
      subtitle="Live rankings of Lumora staff by KPI score, automatic in-game duty hours, and report resolutions."
      actions={
        <>
          <div className="flex items-center rounded-full border border-white/12 bg-[#141414] p-1">
            {PERIODS.map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => setDays(p.days)}
                className={cn(
                  'cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  days === p.days ? 'bg-violet-500/25 text-white' : 'text-white/60 hover:text-white'
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          {isSuperadmin ? (
            <Link
              to="/panel/admin/staff-kpi"
              className="glass-action px-3.5 py-2 text-xs font-medium"
            >
              <span className="relative z-10 inline-flex items-center gap-1.5">
                Payroll KPI
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          ) : null}

          <GlassButton
            type="button"
            onClick={() => void loadLeaderboard()}
            className="px-3 py-2 text-xs"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Refresh
          </GlassButton>
        </>
      }
    >
      <div ref={rootRef} className="space-y-6">
        {loadError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            <span>
              <strong className="font-semibold text-rose-100">Failed to load Staff Leaderboard:</strong>{' '}
              {loadError}
            </span>
            <GlassButton
              type="button"
              onClick={() => void loadLeaderboard()}
              className="px-3 py-1.5 text-xs"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              Retry
            </GlassButton>
          </div>
        ) : null}

        {/* Summary Strip */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SpecularCard className="p-4">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>Live On-Shift</span>
              <Users className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
              {data?.summary.onShiftCount ?? 0}
              <span className="text-sm font-normal text-white/45">
                {' '}
                / {data?.summary.totalTrackedStaff ?? 0}
              </span>
            </p>
          </SpecularCard>
          <SpecularCard className="p-4">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>Combined Duty Hours</span>
              <Clock className="h-4 w-4 text-violet-300" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
              {data?.summary.totalShiftHours ?? 0} h
            </p>
          </SpecularCard>
          <SpecularCard className="p-4">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>Reports Resolved</span>
              <ShieldCheck className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
              {data?.summary.totalReportsResolved ?? 0}
            </p>
          </SpecularCard>
          <SpecularCard className="p-4">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>Team Average KPI</span>
              <Award className="h-4 w-4 text-amber-300" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-violet-200">
              {data?.summary.avgKpiScore ?? 0} / 100
            </p>
          </SpecularCard>
        </div>

        {/* Sort & Role Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-white/55">Rank by:</span>
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={cn(
                  'cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                  sortBy === opt.id
                    ? 'border-violet-400/45 bg-violet-500/20 text-white'
                    : 'border-white/10 bg-[#141414] text-white/65 hover:text-white'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | StaffRole)}
            aria-label="Filter by staff role"
            className="rounded-full border border-white/12 bg-[#141414] px-4 py-1.5 text-xs text-white"
          >
            <option value="all">All Staff Roles</option>
            <option value="founder">Founder</option>
            <option value="developer">Developer</option>
            <option value="head_admin">Head Admin</option>
            <option value="admin">Admin</option>
            <option value="helper">Helper</option>
          </select>
        </div>

        {/* Top 3 Staff Podium */}
        {top3.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-3">
            {top3.map((entry, idx) => {
              const displayRank = idx + 1;
              const isSelf = user?.discordId === entry.discordId;
              return (
                <SpecularCard
                  key={entry.discordId}
                  className={cn(
                    'staff-lb-podium p-6 border',
                    displayRank === 1
                      ? 'border-violet-400/35'
                      : displayRank === 2
                        ? 'border-white/18'
                        : 'border-amber-400/20'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold',
                        displayRank === 1
                          ? 'border-violet-400/45 bg-violet-500/20 text-violet-200'
                          : displayRank === 2
                            ? 'border-slate-300/35 bg-slate-300/15 text-slate-200'
                            : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                      )}
                    >
                      {displayRank === 1 ? (
                        <Trophy className="h-3.5 w-3.5" />
                      ) : (
                        <Medal className="h-3.5 w-3.5" />
                      )}
                      #{displayRank} Top Staff
                    </span>
                    {entry.isOnShift ? (
                      <StatusBadge status="active" />
                    ) : (
                      <RoleBadge role={entry.staffRole} />
                    )}
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <h2 className="truncate text-lg font-semibold text-white">{entry.staffName}</h2>
                    {isSelf ? (
                      <span className="rounded-full bg-violet-500/25 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                        You
                      </span>
                    ) : null}
                  </div>
                  {entry.isOnShift ? (
                    <div className="mt-1">
                      <RoleBadge role={entry.staffRole} />
                    </div>
                  ) : null}

                  <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-white/8 bg-[#0B0B0F] p-3 text-center">
                    <div>
                      <p className="text-[11px] text-white/50">KPI</p>
                      <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-violet-300">
                        {entry.kpiScore}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-white/50">Duty</p>
                      <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-white">
                        {entry.totalShiftHours}h
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-white/50">Resolved</p>
                      <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-300">
                        {entry.reportsResolved}
                      </p>
                    </div>
                  </div>
                </SpecularCard>
              );
            })}
          </div>
        ) : null}

        {/* Full Staff Leaderboard Table */}
        <SpecularCard className="p-5">
          <h2 className="text-base font-semibold text-white">Full Staff Standings</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-white/55">
                  <th className="py-2.5 pr-4 font-medium">Rank</th>
                  <th className="py-2.5 pr-4 font-medium">Staff Member</th>
                  <th className="py-2.5 pr-4 font-medium">Role</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 pr-4 font-medium">Duty Hours</th>
                  <th className="py-2.5 pr-4 font-medium">Reports Resolved</th>
                  <th className="py-2.5 pr-4 font-medium">Admin Replies</th>
                  <th className="py-2.5 pr-4 font-medium">KPI Score</th>
                  <th className="py-2.5 font-medium text-right">Tier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-white/50">
                      Loading staff standings...
                    </td>
                  </tr>
                ) : filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-white/50">
                      No staff activity recorded in this period yet. Shifts populate automatically when staff connect to FiveM.
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map((entry, idx) => {
                    const isSelf = user?.discordId === entry.discordId;
                    return (
                      <tr
                        key={entry.discordId}
                        className={cn(
                          'text-white/85',
                          isSelf ? 'bg-violet-500/10' : 'hover:bg-white/[0.02]'
                        )}
                      >
                        <td className="py-3 pr-4 font-mono font-semibold text-violet-300">
                          #{idx + 1}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="font-semibold text-white">{entry.staffName}</span>
                          {isSelf ? (
                            <span className="ml-2 rounded-full bg-violet-500/25 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                              You
                            </span>
                          ) : null}
                        </td>
                        <td className="py-3 pr-4">
                          <RoleBadge role={entry.staffRole} />
                        </td>
                        <td className="py-3 pr-4">
                          {entry.isOnShift ? (
                            <StatusBadge status="active" />
                          ) : (
                            <span className="text-white/45">Offline</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums">
                          {entry.totalShiftHours} h ({entry.shiftCount} shifts)
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums">
                          {entry.reportsResolved} / {entry.reportsClaimed}
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums">
                          {entry.webRepliesCount}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                              <div
                                className="h-full rounded-full bg-violet-400"
                                style={{ width: `${entry.kpiScore}%` }}
                              />
                            </div>
                            <span className="font-mono font-semibold tabular-nums text-white">
                              {entry.kpiScore}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 text-right">
                          <span
                            className={cn(
                              'inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold',
                              entry.payrollTier === 'A'
                                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                                : entry.payrollTier === 'B'
                                  ? 'border-amber-400/35 bg-amber-500/15 text-amber-300'
                                  : 'border-rose-400/35 bg-rose-500/15 text-rose-300'
                            )}
                          >
                            Tier {entry.payrollTier}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </SpecularCard>
      </div>
    </PanelLayout>
  );
}
