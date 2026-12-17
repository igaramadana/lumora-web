import { useEffect, useState } from 'react';
import { Clock, CheckCircle2, Laptop, Trash2, Radio } from 'lucide-react';
import { PanelLayout } from '../../components/layout/PanelLayout';
import { SpecularCard, StatusBadge } from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import { formatDateTime, formatDuration } from '../../lib/format';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import type { StaffShiftRecord } from '../../types/lumora';

interface MyShiftResponse {
  bridgeConnected: boolean;
  activeShift: {
    id: number;
    clockInAt: string;
    durationSec: number;
    serverId: number | null;
  } | null;
  weekly: {
    shiftCount: number;
    totalSec: number;
    reportsClaimed: number;
    reportsResolved: number;
  };
  history: StaffShiftRecord[];
}

export function MyShiftPage() {
  const { sessions, fetchSessions, revokeSession } = useAuthStore();
  const pushToast = useToastStore((s) => s.push);
  const [data, setData] = useState<MyShiftResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tickOffset, setTickOffset] = useState(0);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRequest<MyShiftResponse>('/api/staff/my-shift');
        setData(res);
      } catch (err) {
        pushToast({ tone: 'error', title: 'Failed to load shift data', description: (err as Error).message });
      } finally {
        setLoading(false);
      }
    })();
    void fetchSessions();
  }, [fetchSessions, pushToast]);

  useEffect(() => {
    if (!data?.activeShift) return;
    const id = window.setInterval(() => setTickOffset((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [data?.activeShift]);

  return (
    <PanelLayout
      title="My Automatic Shifts & Sessions"
      subtitle="Clock-In and Clock-Out are recorded automatically whenever you connect to or leave the Lumora FiveM server."
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SpecularCard className="p-5">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>In-Game Shift Status</span>
              <Radio className="h-4 w-4 text-violet-300" />
            </div>
            <div className="mt-3">
              {data?.activeShift ? (
                <>
                  <StatusBadge status="active" />
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
                    {formatDuration(data.activeShift.durationSec + tickOffset)}
                  </p>
                </>
              ) : (
                <>
                  <span className="inline-flex rounded-full border border-white/15 bg-white/8 px-2.5 py-0.5 text-xs font-semibold text-white/65">
                    Off-Shift
                  </span>
                  <p className="mt-2 text-xs text-white/50">
                    Starts automatically upon FiveM login
                  </p>
                </>
              )}
            </div>
          </SpecularCard>

          <SpecularCard className="p-5">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>Total Hours (7 Days)</span>
              <Clock className="h-4 w-4 text-violet-300" />
            </div>
            <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-white">
              {formatDuration(data?.weekly.totalSec || 0)}
            </p>
            <p className="mt-1 text-xs text-white/55">{data?.weekly.shiftCount || 0} shift sessions</p>
          </SpecularCard>

          <SpecularCard className="p-5">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>Reports Handled (7 Days)</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-white">
              {data?.weekly.reportsResolved || 0}
              <span className="text-sm font-normal text-white/50">
                {' '}
                / {data?.weekly.reportsClaimed || 0} claimed
              </span>
            </p>
            <p className="mt-1 text-xs text-white/55">Combined in-game & web panel totals</p>
          </SpecularCard>

          <SpecularCard className="p-5">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span>Active Login Devices</span>
              <Laptop className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-white">
              {sessions.length}
            </p>
            <p className="mt-1 text-xs text-white/55">Multi-login Discord OAuth2</p>
          </SpecularCard>
        </div>

        <SpecularCard className="p-5">
          <h2 className="text-base font-semibold text-white">My Clock-In / Clock-Out History</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-white/55">
                  <th className="py-2.5 pr-4 font-medium">Clock-In</th>
                  <th className="py-2.5 pr-4 font-medium">Clock-Out</th>
                  <th className="py-2.5 pr-4 font-medium">Duration</th>
                  <th className="py-2.5 pr-4 font-medium">Server ID</th>
                  <th className="py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-white/50">
                      Loading shift history...
                    </td>
                  </tr>
                ) : !data?.history.length ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-white/50">
                      No shift records found yet.
                    </td>
                  </tr>
                ) : (
                  data.history.map((s) => (
                    <tr key={s.id} className="text-xs text-white/80">
                      <td className="py-3 pr-4 font-mono">{formatDateTime(s.clockInAt)}</td>
                      <td className="py-3 pr-4 font-mono">
                        {s.clockOutAt ? formatDateTime(s.clockOutAt) : 'Active'}
                      </td>
                      <td className="py-3 pr-4 font-mono font-semibold tabular-nums text-violet-200">
                        {formatDuration(s.durationSec)}
                      </td>
                      <td className="py-3 pr-4 font-mono">{s.serverId ?? '-'}</td>
                      <td className="py-3">
                        {s.clockOutAt ? (
                          <span className="rounded-full border border-white/12 bg-white/6 px-2.5 py-0.5 text-[11px] text-white/70">
                            {s.endReason === 'server_left' ? 'Auto Out' : 'Manual'}
                          </span>
                        ) : (
                          <StatusBadge status="active" />
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SpecularCard>

        <SpecularCard className="p-5">
          <h2 className="text-base font-semibold text-white">Active Device Sessions</h2>
          <p className="mt-1 text-xs text-white/60">
            Your Discord staff account supports simultaneous multi-device sessions. Revoke any unrecognized browser session below.
          </p>
          <div className="mt-4 space-y-2.5">
            {sessions.map((sess) => (
              <div
                key={sess.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B0B0F] p-3.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">
                      {sess.isCurrent ? 'Current Device' : 'Other Device'}
                    </span>
                    <span className="font-mono text-white/50">{sess.ipAddress}</span>
                  </div>
                  <p className="mt-0.5 truncate text-white/55">{sess.userAgent}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-white/45">
                    Signed in: {formatDateTime(sess.createdAt)} · Last active: {formatDateTime(sess.lastSeenAt)}
                  </p>
                </div>
                {!sess.isCurrent ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await revokeSession(sess.id);
                      pushToast({ tone: 'info', title: 'Device session revoked' });
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rose-400/25 bg-rose-500/12 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Revoke
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </SpecularCard>
      </div>
    </PanelLayout>
  );
}
