import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  Award,
  CalendarRange,
  Clock,
  Download,
  Filter,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PanelLayout } from '../../components/layout/PanelLayout';
import {
  GlassButton,
  LiquidButton,
  RoleBadge,
  SpecularCard,
  StatusBadge,
} from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import { formatDateTime, formatDuration, formatIdr } from '../../lib/format';
import { useToastStore } from '../../stores/useToastStore';
import { gsap, useGSAP } from '../../lib/gsap';
import { cn } from '../../lib/cn';
import type { StaffKpiAnalyticsResponse, StaffKpiConfig } from '../../types/lumora';

const PERIOD_OPTIONS = [
  { days: 7, label: '7 Days' },
  { days: 14, label: '14 Days' },
  { days: 30, label: '30 Days' },
  { days: 90, label: '90 Days' },
];

function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDate(isoDate: string | undefined): string {
  if (!isoDate) return '-';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function StaffKpiPage() {
  const pushToast = useToastStore((s) => s.push);
  const kpiRootRef = useRef<HTMLDivElement>(null);
  const logsSectionRef = useRef<HTMLDivElement>(null);

  const [rangeMode, setRangeMode] = useState<'preset' | 'custom'>('preset');
  const [days, setDays] = useState(7);

  // Default custom picker inputs to last 7 days
  const [draftFrom, setDraftFrom] = useState(() => {
    const now = new Date();
    return toLocalIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
  });
  const [draftTo, setDraftTo] = useState(() => toLocalIsoDate(new Date()));
  const [appliedFrom, setAppliedFrom] = useState('');
  const [appliedTo, setAppliedTo] = useState('');

  // Shift log table filters
  const [selectedStaffId, setSelectedStaffId] = useState('all');
  const [logSearch, setLogSearch] = useState('');

  const [data, setData] = useState<StaffKpiAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [configDraft, setConfigDraft] = useState<StaffKpiConfig | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  const queryParams = useMemo(() => {
    const params = new URLSearchParams();
    if (rangeMode === 'custom' && appliedFrom && appliedTo) {
      params.set('from', appliedFrom);
      params.set('to', appliedTo);
    } else {
      params.set('days', String(days));
    }
    return params.toString();
  }, [rangeMode, appliedFrom, appliedTo, days]);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiRequest<StaffKpiAnalyticsResponse>(`/api/staff/kpi?${queryParams}`);
      setData(res);
      setConfigDraft(res.config);
      if (rangeMode === 'preset') {
        setDraftFrom(res.fromDate);
        setDraftTo(res.toDate);
      }
    } catch (err) {
      const msg = (err as Error).message || 'Unknown error while loading KPI analytics.';
      setLoadError(msg);
      pushToast({
        tone: 'error',
        title: 'Failed to load Staff KPI',
        description: msg,
      });
    } finally {
      setLoading(false);
    }
  }, [queryParams, rangeMode, pushToast]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const handleSelectPreset = (nextDays: number) => {
    setRangeMode('preset');
    setDays(nextDays);
  };

  const handleApplyCustomRange = (e: FormEvent) => {
    e.preventDefault();
    if (!draftFrom || !draftTo) {
      pushToast({ tone: 'error', title: 'Select both Start Date and End Date' });
      return;
    }
    let start = draftFrom;
    let end = draftTo;
    if (start > end) {
      [start, end] = [end, start];
      setDraftFrom(start);
      setDraftTo(end);
    }
    setAppliedFrom(start);
    setAppliedTo(end);
    setRangeMode('custom');
  };

  const handleInspectStaffLogs = (discordId: string) => {
    setSelectedStaffId(discordId);
    logsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const filteredShifts = useMemo(() => {
    const list = data?.recentShifts || [];
    const q = logSearch.trim().toLowerCase();
    return list.filter((s) => {
      if (selectedStaffId !== 'all' && s.discordId !== selectedStaffId) return false;
      if (!q) return true;
      return `${s.staffName} ${s.staffRole} ${s.discordId || ''}`.toLowerCase().includes(q);
    });
  }, [data?.recentShifts, selectedStaffId, logSearch]);

  const filteredShiftTotalSec = useMemo(
    () => filteredShifts.reduce((acc, s) => acc + s.durationSec, 0),
    [filteredShifts]
  );

  const staffFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of data?.staff || []) {
      map.set(s.discordId, s.staffName);
    }
    for (const sh of data?.recentShifts || []) {
      if (sh.discordId && !map.has(sh.discordId)) {
        map.set(sh.discordId, sh.staffName);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [data?.staff, data?.recentShifts]);

  const activeRangeLabel = data
    ? `${formatShortDate(data.fromDate)} – ${formatShortDate(data.toDate)} (${data.periodDays}d)`
    : `${days} Days`;

  const shiftsExportHref = useMemo(() => {
    const params = new URLSearchParams(queryParams);
    if (selectedStaffId !== 'all') {
      params.set('staffId', selectedStaffId);
    }
    return `/api/staff/kpi/shifts-export?${params.toString()}`;
  }, [queryParams, selectedStaffId]);

  useGSAP(
    () => {
      if (!data) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.kpi-card-stagger', {
          y: 16,
          autoAlpha: 0,
          duration: 0.45,
          stagger: 0.05,
          ease: 'power2.out',
          clearProps: 'transform,opacity,visibility',
        });
      });
      return () => mm.revert();
    },
    { scope: kpiRootRef, dependencies: [Boolean(data)] }
  );

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    if (!configDraft) return;
    setSavingConfig(true);
    try {
      await apiRequest('/api/staff/kpi/config', {
        method: 'PUT',
        body: JSON.stringify(configDraft),
      });
      pushToast({ tone: 'success', title: 'KPI & Payroll formula updated' });
      setShowConfig(false);
      await loadAnalytics();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Failed to save configuration', description: (err as Error).message });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleForceCloseShift = async (shiftId: number) => {
    try {
      await apiRequest(`/api/staff/shifts/${shiftId}/close`, { method: 'POST' });
      pushToast({ tone: 'info', title: 'Shift closed manually' });
      await loadAnalytics();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Failed to close shift', description: (err as Error).message });
    }
  };

  const summary = data?.summary;

  return (
    <PanelLayout
      title="Staff Monitoring & Payroll KPI Analytics"
      subtitle="Automatic Clock-In/Clock-Out telemetry from FiveM and weighted KPI scoring for Founders, Developers, and Head Admins."
      actions={
        <>
          <GlassButton
            type="button"
            onClick={() => setShowConfig((v) => !v)}
            className="px-3.5 py-2 text-xs"
          >
            <Settings2 className="h-3.5 w-3.5" />
            KPI Settings
          </GlassButton>

          <a
            href={`/api/staff/kpi/export?${queryParams}`}
            className="lumora-liquid-button px-4 py-2 text-xs"
          >
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <Download className="h-3.5 w-3.5" />
              Export KPI CSV
            </span>
          </a>
        </>
      }
    >
      <div ref={kpiRootRef} className="space-y-6">
        {loadError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            <span>
              <strong className="font-semibold text-white">Failed to load Staff KPI:</strong>{' '}
              {loadError}
            </span>
            <GlassButton
              type="button"
              onClick={() => void loadAnalytics()}
              className="px-3 py-1.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </GlassButton>
          </div>
        ) : null}

        {/* Date Range & Quick Period Filter Bar */}
        <SpecularCard className="p-4">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center rounded-full border border-white/12 bg-[#0B0B0F] p-1">
                {PERIOD_OPTIONS.map((opt) => (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => handleSelectPreset(opt.days)}
                    className={cn(
                      'cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors',
                      rangeMode === 'preset' && days === opt.days
                        ? 'bg-violet-500/25 text-white'
                        : 'text-white/60 hover:text-white'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/25 bg-violet-500/10 px-3 py-1 font-mono text-[11px] text-violet-200">
                <CalendarRange className="h-3.5 w-3.5" />
                {activeRangeLabel}
              </span>
            </div>

            <form
              onSubmit={handleApplyCustomRange}
              className="flex flex-wrap items-end gap-2.5"
            >
              <div>
                <label htmlFor="kpi-from-date" className="block text-[11px] text-white/55">
                  From Date
                </label>
                <input
                  id="kpi-from-date"
                  type="date"
                  value={draftFrom}
                  onChange={(e) => setDraftFrom(e.target.value)}
                  className="mt-1 rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-1.5 font-mono text-xs text-white focus:border-violet-400/60 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="kpi-to-date" className="block text-[11px] text-white/55">
                  To Date
                </label>
                <input
                  id="kpi-to-date"
                  type="date"
                  value={draftTo}
                  onChange={(e) => setDraftTo(e.target.value)}
                  className="mt-1 rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-1.5 font-mono text-xs text-white focus:border-violet-400/60 focus:outline-none"
                />
              </div>
              <GlassButton type="submit" className="px-3.5 py-2 text-xs">
                <Filter className="h-3.5 w-3.5 text-violet-300" />
                Apply Date Range
              </GlassButton>
            </form>
          </div>
        </SpecularCard>
        {showConfig && configDraft ? (
          <SpecularCard className="p-5">
            <form onSubmit={handleSaveConfig} className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Payroll KPI Targets & Weighting
                  </h2>
                  <p className="text-xs text-white/60">
                    Total weights (Shift Hours + Reports + Consistency) must equal 100%. Base payroll is optional (set 0 to leave unpriced).
                  </p>
                </div>
                <span className="font-mono text-xs text-violet-300">
                  Total Weight:{' '}
                  {configDraft.weightHours +
                    configDraft.weightReports +
                    configDraft.weightConsistency}
                  %
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="kpi-target-hours" className="block text-xs text-white/70">Target Hours / Week</label>
                  <input
                    id="kpi-target-hours"
                    type="number"
                    min={1}
                    max={168}
                    step="0.5"
                    value={configDraft.targetWeeklyHours}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, targetWeeklyHours: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="kpi-target-reports" className="block text-xs text-white/70">Target Reports / Week</label>
                  <input
                    id="kpi-target-reports"
                    type="number"
                    min={1}
                    max={500}
                    value={configDraft.targetWeeklyReports}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        targetWeeklyReports: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="kpi-w-hours" className="block text-xs text-white/70">Shift Hours Weight (%)</label>
                  <input
                    id="kpi-w-hours"
                    type="number"
                    min={0}
                    max={100}
                    value={configDraft.weightHours}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, weightHours: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="kpi-w-reports" className="block text-xs text-white/70">Reports Weight (%)</label>
                  <input
                    id="kpi-w-reports"
                    type="number"
                    min={0}
                    max={100}
                    value={configDraft.weightReports}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, weightReports: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="kpi-w-consistency" className="block text-xs text-white/70">Consistency Weight (%)</label>
                  <input
                    id="kpi-w-consistency"
                    type="number"
                    min={0}
                    max={100}
                    value={configDraft.weightConsistency}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        weightConsistency: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="kpi-tier-a" className="block text-xs text-white/70">Tier A Min. Score</label>
                  <input
                    id="kpi-tier-a"
                    type="number"
                    min={50}
                    max={100}
                    value={configDraft.tierAMinScore}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, tierAMinScore: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="kpi-tier-b" className="block text-xs text-white/70">Tier B Min. Score</label>
                  <input
                    id="kpi-tier-b"
                    type="number"
                    min={10}
                    max={95}
                    value={configDraft.tierBMinScore}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, tierBMinScore: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="kpi-base-pay" className="block text-xs text-white/70">Tier A Base Payroll (IDR)</label>
                  <input
                    id="kpi-base-pay"
                    type="number"
                    min={0}
                    step={50000}
                    value={configDraft.basePayrollIdr}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, basePayrollIdr: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <GlassButton type="button" onClick={() => setShowConfig(false)} className="text-xs">
                  Cancel
                </GlassButton>
                <LiquidButton type="submit" disabled={savingConfig} className="text-xs">
                  {savingConfig ? 'Saving...' : 'Save KPI Formula'}
                </LiquidButton>
              </div>
            </form>
          </SpecularCard>
        ) : null}

        {/* KPI Analytics Cards */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <SpecularCard className="kpi-card-stagger p-5">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>Live Staff On-Shift</span>
              <Users className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-white">
              {summary?.onShiftCount ?? 0}
              <span className="text-sm font-normal text-white/45">
                {' '}
                / {summary?.totalTrackedStaff ?? 0}
              </span>
            </p>
            <p className="mt-1 text-xs text-white/55">Automatic FiveM clock-in</p>
          </SpecularCard>

          <SpecularCard className="kpi-card-stagger p-5">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>Total Duty Hours ({data?.periodDays ?? days}d)</span>
              <Clock className="h-4 w-4 text-violet-300" />
            </div>
            <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-white">
              {summary?.totalShiftHours ?? 0}
              <span className="text-sm font-normal text-white/45"> hrs</span>
            </p>
            <p className="mt-1 text-xs text-white/55">
              {data?.totalShiftsInRange ?? 0} total duty sessions logged
            </p>
          </SpecularCard>

          <SpecularCard className="kpi-card-stagger p-5">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>Reports Resolved ({data?.periodDays ?? days}d)</span>
              <ShieldCheck className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-white">
              {summary?.totalReportsResolved ?? 0}
            </p>
            <p className="mt-1 text-xs text-white/55">In-game & Web Report Desk</p>
          </SpecularCard>

          <SpecularCard className="kpi-card-stagger p-5">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>Average KPI Score</span>
              <Award className="h-4 w-4 text-amber-300" />
            </div>
            <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-white">
              {summary?.avgKpiScore ?? 0}
              <span className="text-sm font-normal text-white/45"> / 100</span>
            </p>
            <p className="mt-1 text-xs text-white/55">
              {summary?.targetMetCount ?? 0} staff reached Tier A
            </p>
          </SpecularCard>

          <SpecularCard className="kpi-card-stagger p-5">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>Estimated Payroll</span>
              <Wallet className="h-4 w-4 text-violet-300" />
            </div>
            <p className="mt-3 font-mono text-xl font-semibold tabular-nums text-violet-200">
              {summary && summary.totalEstimatedPayrollIdr > 0
                ? formatIdr(summary.totalEstimatedPayrollIdr)
                : 'Not Set'}
            </p>
            <p className="mt-1 text-xs text-white/55">Configure base pay in KPI Settings</p>
          </SpecularCard>
        </div>

        {/* Daily Trend Chart */}
        <SpecularCard className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Daily Duty Hours & Report Resolution Trend
              </h2>
              <p className="text-xs text-white/60">
                Queried directly from MySQL tables <code className="font-mono">lumora_staff_shifts</code> and <code className="font-mono">reports</code>.
              </p>
            </div>
            <GlassButton type="button" onClick={() => void loadAnalytics()} className="px-3 py-1.5 text-xs">
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              Reload
            </GlassButton>
          </div>

          <div className="mt-5 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.dailyTrend || []} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="lumoraShiftFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="lumoraReportFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#34d399" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#34d399" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="date"
                  stroke="rgba(255,255,255,0.45)"
                  fontSize={11}
                  tickFormatter={(v: string) => v.slice(5)}
                />
                <YAxis stroke="rgba(255,255,255,0.45)" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B0B0F',
                    border: '1px solid rgba(255,255,255,0.14)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="shiftHours"
                  name="Shift Hours"
                  stroke="#a78bfa"
                  strokeWidth={2}
                  fill="url(#lumoraShiftFill)"
                />
                <Area
                  type="monotone"
                  dataKey="reportsResolved"
                  name="Reports Resolved"
                  stroke="#34d399"
                  strokeWidth={2}
                  fill="url(#lumoraReportFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SpecularCard>

        {/* Staff KPI Payroll Table */}
        <SpecularCard className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                Staff KPI & Payroll Eligibility Breakdown ({activeRangeLabel})
              </h2>
              <p className="mt-0.5 text-xs text-white/60">
                Ranked by weighted duty hours, resolved tickets, and active day consistency. Click any staff member to inspect their exact Clock-In/Out logs below.
              </p>
            </div>
            <Activity className="h-4 w-4 text-violet-300" />
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-white/55">
                  <th className="py-3 pr-4 font-medium">Staff Member</th>
                  <th className="py-3 pr-4 font-medium">Role</th>
                  <th className="py-3 pr-4 font-medium">Status</th>
                  <th className="py-3 pr-4 font-medium">Duty Hours</th>
                  <th className="py-3 pr-4 font-medium">Active Days</th>
                  <th className="py-3 pr-4 font-medium">Reports (Done/Claimed)</th>
                  <th className="py-3 pr-4 font-medium">KPI Score</th>
                  <th className="py-3 pr-4 font-medium">Tier</th>
                  <th className="py-3 font-medium text-right">Est. Payroll</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-white/50">
                      Calculating KPI metrics from Lumora MySQL...
                    </td>
                  </tr>
                ) : !data?.staff.length ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-white/50">
                      No staff shift logs recorded for {activeRangeLabel}. Shifts log automatically when staff join FiveM.
                    </td>
                  </tr>
                ) : (
                  data.staff.map((row) => (
                    <tr key={row.discordId} className="text-white/85 hover:bg-white/[0.02]">
                      <td className="py-3.5 pr-4">
                        <button
                          type="button"
                          onClick={() => handleInspectStaffLogs(row.discordId)}
                          className="cursor-pointer text-left group"
                        >
                          <p className="font-semibold text-white group-hover:text-violet-300 transition-colors">
                            {row.staffName}
                          </p>
                          <p className="font-mono text-[11px] text-white/45">
                            {row.discordId} · View logs
                          </p>
                        </button>
                      </td>
                      <td className="py-3.5 pr-4">
                        <RoleBadge role={row.staffRole} />
                      </td>
                      <td className="py-3.5 pr-4">
                        {row.isOnShift ? (
                          <StatusBadge status="active" />
                        ) : (
                          <span className="text-white/45">Offline</span>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 font-mono tabular-nums">
                        <span className="font-semibold text-white">{row.totalShiftHours} h</span>
                        <span className="block text-[11px] text-white/45">{row.shiftCount} shifts</span>
                      </td>
                      <td className="py-3.5 pr-4 font-mono tabular-nums">{row.activeDays} days</td>
                      <td className="py-3.5 pr-4 font-mono tabular-nums">
                        {row.reportsResolved} / {row.reportsClaimed}
                        {row.avgResolveMinutes !== null ? (
                          <span className="block text-[11px] text-white/45">
                            avg {row.avgResolveMinutes}m
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-violet-400"
                              style={{ width: `${row.kpiScore}%` }}
                            />
                          </div>
                          <span className="font-mono font-semibold tabular-nums text-white">
                            {row.kpiScore}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 pr-4">
                        <span
                          className={cn(
                            'inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold',
                            row.payrollTier === 'A'
                              ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                              : row.payrollTier === 'B'
                                ? 'border-amber-400/35 bg-amber-500/15 text-amber-300'
                                : 'border-rose-400/35 bg-rose-500/15 text-rose-300'
                          )}
                        >
                          Tier {row.payrollTier}
                        </span>
                      </td>
                      <td className="py-3.5 text-right font-mono tabular-nums text-violet-200">
                        {row.estimatedPayrollIdr > 0 ? formatIdr(row.estimatedPayrollIdr) : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SpecularCard>

        {/* Shift Logs for Selected Date Range */}
        <div ref={logsSectionRef}>
          <SpecularCard className="p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Duty Clock-In / Clock-Out Logs ({activeRangeLabel})
                </h2>
                <p className="mt-0.5 text-xs text-white/60">
                  Showing {filteredShifts.length} of {data?.totalShiftsInRange ?? 0} sessions · Total filtered duration:{' '}
                  <span className="font-mono font-semibold text-violet-200">
                    {formatDuration(filteredShiftTotalSec)}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div>
                  <label htmlFor="shift-staff-filter" className="sr-only">
                    Filter logs by staff member
                  </label>
                  <select
                    id="shift-staff-filter"
                    value={selectedStaffId}
                    onChange={(e) => setSelectedStaffId(e.target.value)}
                    className="rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-2 text-xs leading-4 text-white focus:border-violet-400/60 focus:outline-none"
                  >
                    <option value="all">All Staff Members</option>
                    {staffFilterOptions.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="relative">
                  <label htmlFor="shift-log-search" className="sr-only">
                    Search shift logs
                  </label>
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/45"
                    aria-hidden="true"
                  />
                  <input
                    id="shift-log-search"
                    type="search"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Search staff or role..."
                    className="rounded-xl border border-white/12 bg-[#0B0B0F] py-2 pr-3 pl-8 text-xs text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                  />
                </div>

                {selectedStaffId !== 'all' || logSearch ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStaffId('all');
                      setLogSearch('');
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/12 bg-white/5 px-2.5 py-2 text-xs text-white/75 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Clear</span>
                  </button>
                ) : null}

                <a
                  href={shiftsExportHref}
                  className="glass-action px-3.5 py-2 text-xs font-medium"
                >
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <Download className="h-3.5 w-3.5 text-violet-300" />
                    Export Logs CSV
                  </span>
                </a>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-white/55">
                    <th className="py-2.5 pr-4 font-medium">Staff Member</th>
                    <th className="py-2.5 pr-4 font-medium">Role</th>
                    <th className="py-2.5 pr-4 font-medium">Clock-In</th>
                    <th className="py-2.5 pr-4 font-medium">Clock-Out</th>
                    <th className="py-2.5 pr-4 font-medium">Duration</th>
                    <th className="py-2.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {filteredShifts.map((s) => (
                    <tr key={s.id} className="text-white/80 hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 font-medium text-white">{s.staffName}</td>
                      <td className="py-3 pr-4">
                        <RoleBadge role={s.staffRole} />
                      </td>
                      <td className="py-3 pr-4 font-mono">{formatDateTime(s.clockInAt)}</td>
                      <td className="py-3 pr-4 font-mono">
                        {s.clockOutAt ? formatDateTime(s.clockOutAt) : 'Active'}
                      </td>
                      <td className="py-3 pr-4 font-mono tabular-nums text-violet-200">
                        {formatDuration(s.durationSec)}
                      </td>
                      <td className="py-3 text-right">
                        {!s.clockOutAt ? (
                          <button
                            type="button"
                            onClick={() => void handleForceCloseShift(s.id)}
                            className="cursor-pointer rounded-full border border-rose-400/30 bg-rose-500/15 px-3 py-1 text-[11px] font-medium text-rose-200 hover:bg-rose-500/25"
                          >
                            Force Close
                          </button>
                        ) : (
                          <span className="text-white/45">
                            {s.endReason === 'server_left' ? 'Auto Out' : 'Manual'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!filteredShifts.length ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-white/50">
                        No clock-in or clock-out records found for {activeRangeLabel}
                        {selectedStaffId !== 'all' ? ' for the selected staff member' : ''}.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </SpecularCard>
        </div>
      </div>
    </PanelLayout>
  );
}
