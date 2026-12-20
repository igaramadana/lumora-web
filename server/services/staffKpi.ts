import type { RowDataPacket } from 'mysql2';
import { getDbPool } from '../db/pool.js';
import type { StaffRole } from '../config/env.js';

export interface KpiConfig {
  targetWeeklyHours: number;
  targetWeeklyReports: number;
  weightHours: number;
  weightReports: number;
  weightConsistency: number;
  tierAMinScore: number;
  tierBMinScore: number;
  basePayrollIdr: number;
}

export interface StaffKpiRow {
  discordId: string;
  staffName: string;
  staffRole: StaffRole;
  isOnShift: boolean;
  activeShiftStartedAt: string | null;
  totalShiftSec: number;
  totalShiftHours: number;
  shiftCount: number;
  activeDays: number;
  reportsClaimed: number;
  reportsResolved: number;
  avgResolveMinutes: number | null;
  webRepliesCount: number;
  hoursScore: number;
  reportsScore: number;
  consistencyScore: number;
  kpiScore: number;
  payrollTier: 'A' | 'B' | 'C';
  estimatedPayrollIdr: number;
}

export interface DailyActivityPoint {
  date: string;
  shiftHours: number;
  reportsResolved: number;
  activeStaff: number;
}

export async function getKpiConfig(): Promise<KpiConfig> {
  const db = getDbPool();
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT * FROM lumora_kpi_config WHERE id = 1 LIMIT 1'
  );
  const r = rows[0];
  return {
    targetWeeklyHours: Number(r?.target_weekly_hours ?? 14),
    targetWeeklyReports: Number(r?.target_weekly_reports ?? 15),
    weightHours: Number(r?.weight_hours ?? 50),
    weightReports: Number(r?.weight_reports ?? 35),
    weightConsistency: Number(r?.weight_consistency ?? 15),
    tierAMinScore: Number(r?.tier_a_min_score ?? 85),
    tierBMinScore: Number(r?.tier_b_min_score ?? 65),
    basePayrollIdr: Number(r?.base_payroll_idr ?? 0),
  };
}

export interface KpiRangeOptions {
  days?: number;
  from?: string;
  to?: string;
}

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

function toDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function resolveKpiRange(opts: KpiRangeOptions): {
  fromDate: string;
  toDate: string;
  rangeStartSql: string;
  rangeEndSql: string;
  periodDays: number;
  isCustomRange: boolean;
} {
  const hasFrom = Boolean(opts.from && DATE_ONLY_RE.test(opts.from));
  const hasTo = Boolean(opts.to && DATE_ONLY_RE.test(opts.to));

  if (hasFrom && hasTo && opts.from && opts.to) {
    let startStr = opts.from;
    let endStr = opts.to;
    if (startStr > endStr) {
      [startStr, endStr] = [endStr, startStr];
    }

    const startMs = Date.parse(`${startStr}T00:00:00Z`);
    const endMs = Date.parse(`${endStr}T00:00:00Z`);
    const rawDays = Math.floor((endMs - startMs) / 86400000) + 1;
    const clampedDays = Math.min(180, Math.max(1, rawDays));

    // If user selected >180 days, clamp start date to 180 days before end date
    if (rawDays > 180) {
      const clampedStart = new Date(endMs - 179 * 86400000);
      startStr = clampedStart.toISOString().slice(0, 10);
    }

    return {
      fromDate: startStr,
      toDate: endStr,
      rangeStartSql: `${startStr} 00:00:00`,
      rangeEndSql: `${endStr} 23:59:59`,
      periodDays: clampedDays,
      isCustomRange: true,
    };
  }

  const safeDays = Math.min(90, Math.max(1, Math.floor(opts.days || 7)));
  const now = new Date();
  const endStr = toDateString(now);
  const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (safeDays - 1));
  const startStr = toDateString(startDate);

  return {
    fromDate: startStr,
    toDate: endStr,
    rangeStartSql: `${startStr} 00:00:00`,
    rangeEndSql: `${endStr} 23:59:59`,
    periodDays: safeDays,
    isCustomRange: false,
  };
}

export async function buildStaffKpiAnalytics(input: number | KpiRangeOptions) {
  const range = resolveKpiRange(typeof input === 'number' ? { days: input } : input);
  const { fromDate, toDate, rangeStartSql, rangeEndSql, periodDays, isCustomRange } = range;

  const db = getDbPool();
  const config = await getKpiConfig();
  const periodFactor = periodDays / 7;
  const targetPeriodHours = Math.max(1, config.targetWeeklyHours * periodFactor);
  const targetPeriodReports = Math.max(1, config.targetWeeklyReports * periodFactor);
  const targetActiveDays = Math.max(1, Math.min(periodDays, Math.round(5 * periodFactor)));

  // 1. Shift aggregates per staff within [rangeStartSql, rangeEndSql]
  const [shiftRows] = await db.query<RowDataPacket[]>(
    `SELECT
       discord_id,
       SUBSTRING_INDEX(GROUP_CONCAT(staff_name ORDER BY clock_in_at DESC SEPARATOR '||'), '||', 1) AS staff_name,
       SUBSTRING_INDEX(GROUP_CONCAT(staff_role ORDER BY clock_in_at DESC SEPARATOR '||'), '||', 1) AS staff_role,
       SUM(
         CASE
           WHEN clock_out_at IS NULL THEN GREATEST(duration_sec, TIMESTAMPDIFF(SECOND, clock_in_at, CURRENT_TIMESTAMP))
           ELSE duration_sec
         END
       ) AS total_sec,
       COUNT(*) AS shift_count,
       COUNT(DISTINCT DATE(clock_in_at)) AS active_days,
       MAX(CASE WHEN clock_out_at IS NULL THEN clock_in_at ELSE NULL END) AS active_started_at
     FROM lumora_staff_shifts
     WHERE clock_in_at >= ? AND clock_in_at <= ?
     GROUP BY discord_id`,
    [rangeStartSql, rangeEndSql]
  );

  // 2. Map player_identifiers (citizenid -> discord_id) so in-game claims & web claims match the same staff
  const [idMapRows] = await db.query<RowDataPacket[]>(
    'SELECT player_id, discord FROM player_identifiers WHERE discord IS NOT NULL'
  );
  const identifierToDiscord = new Map<string, string>();
  for (const r of idMapRows) {
    const clean = String(r.discord).replace(/^discord:/, '');
    if (clean) identifierToDiscord.set(String(r.player_id), clean);
  }

  // 3. Reports claimed/resolved in period
  const [reportRows] = await db.query<RowDataPacket[]>(
    `SELECT id, claimed_by, claimed_by_name, status, created_at, resolved_at
     FROM reports
     WHERE updated_at >= ? AND updated_at <= ?
       AND claimed_by IS NOT NULL`,
    [rangeStartSql, rangeEndSql]
  );

  const reportStats = new Map<
    string,
    { claimed: number; resolved: number; resolveMinutesTotal: number; resolveSamples: number }
  >();

  for (const r of reportRows) {
    const rawClaimer = String(r.claimed_by);
    const discordKey = rawClaimer.startsWith('discord:')
      ? rawClaimer.replace(/^discord:/, '')
      : identifierToDiscord.get(rawClaimer) || rawClaimer;

    const bucket = reportStats.get(discordKey) || {
      claimed: 0,
      resolved: 0,
      resolveMinutesTotal: 0,
      resolveSamples: 0,
    };
    bucket.claimed += 1;
    if (r.status === 'resolved') {
      bucket.resolved += 1;
      if (r.created_at && r.resolved_at) {
        const diffMin =
          (new Date(r.resolved_at).getTime() - new Date(r.created_at).getTime()) / 60000;
        if (diffMin >= 0 && diffMin < 10080) {
          bucket.resolveMinutesTotal += diffMin;
          bucket.resolveSamples += 1;
        }
      }
    }
    reportStats.set(discordKey, bucket);
  }

  // 4. Web replies count per staff
  const [replyRows] = await db.query<RowDataPacket[]>(
    `SELECT sender_id, COUNT(*) AS cnt
     FROM report_messages
     WHERE sender_type = 'admin'
       AND created_at >= ? AND created_at <= ?
     GROUP BY sender_id`,
    [rangeStartSql, rangeEndSql]
  );
  const replyMap = new Map<string, number>();
  for (const r of replyRows) {
    const rawSender = String(r.sender_id);
    const key = rawSender.startsWith('discord:')
      ? rawSender.replace(/^discord:/, '')
      : identifierToDiscord.get(rawSender) || rawSender;
    replyMap.set(key, (replyMap.get(key) || 0) + Number(r.cnt || 0));
  }

  const staffList: StaffKpiRow[] = shiftRows.map((row) => {
    const discordId = String(row.discord_id);
    const totalSec = Math.max(0, Number(row.total_sec || 0));
    const totalHours = Number((totalSec / 3600).toFixed(2));
    const activeDays = Number(row.active_days || 0);
    const rStats = reportStats.get(discordId) || {
      claimed: 0,
      resolved: 0,
      resolveMinutesTotal: 0,
      resolveSamples: 0,
    };

    const hoursScore = Math.min(100, Math.round((totalHours / targetPeriodHours) * 100));
    const reportsScore = Math.min(100, Math.round((rStats.resolved / targetPeriodReports) * 100));
    const consistencyScore = Math.min(100, Math.round((activeDays / targetActiveDays) * 100));

    const totalWeight = Math.max(
      1,
      config.weightHours + config.weightReports + config.weightConsistency
    );
    const kpiScore = Math.round(
      (hoursScore * config.weightHours +
        reportsScore * config.weightReports +
        consistencyScore * config.weightConsistency) /
        totalWeight
    );

    const payrollTier: 'A' | 'B' | 'C' =
      kpiScore >= config.tierAMinScore ? 'A' : kpiScore >= config.tierBMinScore ? 'B' : 'C';

    const multiplier = payrollTier === 'A' ? 1 : payrollTier === 'B' ? 0.75 : 0.4;
    const estimatedPayrollIdr =
      config.basePayrollIdr > 0 ? Math.round(config.basePayrollIdr * multiplier) : 0;

    return {
      discordId,
      staffName: String(row.staff_name),
      staffRole: row.staff_role as StaffRole,
      isOnShift: Boolean(row.active_started_at),
      activeShiftStartedAt: row.active_started_at
        ? new Date(row.active_started_at).toISOString()
        : null,
      totalShiftSec: totalSec,
      totalShiftHours: totalHours,
      shiftCount: Number(row.shift_count || 0),
      activeDays,
      reportsClaimed: rStats.claimed,
      reportsResolved: rStats.resolved,
      avgResolveMinutes:
        rStats.resolveSamples > 0
          ? Number((rStats.resolveMinutesTotal / rStats.resolveSamples).toFixed(1))
          : null,
      webRepliesCount: replyMap.get(discordId) || 0,
      hoursScore,
      reportsScore,
      consistencyScore,
      kpiScore,
      payrollTier,
      estimatedPayrollIdr,
    };
  });

  staffList.sort((a, b) => b.kpiScore - a.kpiScore || b.totalShiftSec - a.totalShiftSec);

  // 5. Daily activity trend chart across [fromDate..toDate]
  const [dailyShiftRows] = await db.query<RowDataPacket[]>(
    `SELECT
       DATE_FORMAT(clock_in_at, '%Y-%m-%d') AS day,
       ROUND(SUM(
         CASE
           WHEN clock_out_at IS NULL THEN GREATEST(duration_sec, TIMESTAMPDIFF(SECOND, clock_in_at, CURRENT_TIMESTAMP))
           ELSE duration_sec
         END
       ) / 3600, 2) AS shift_hours,
       COUNT(DISTINCT discord_id) AS active_staff
     FROM lumora_staff_shifts
     WHERE clock_in_at >= ? AND clock_in_at <= ?
     GROUP BY DATE_FORMAT(clock_in_at, '%Y-%m-%d')
     ORDER BY day ASC`,
    [rangeStartSql, rangeEndSql]
  );

  const [dailyReportRows] = await db.query<RowDataPacket[]>(
    `SELECT
       DATE_FORMAT(resolved_at, '%Y-%m-%d') AS day,
       COUNT(*) AS resolved_count
     FROM reports
     WHERE status = 'resolved'
       AND resolved_at >= ? AND resolved_at <= ?
     GROUP BY DATE_FORMAT(resolved_at, '%Y-%m-%d')`,
    [rangeStartSql, rangeEndSql]
  );

  const reportByDay = new Map<string, number>();
  for (const r of dailyReportRows) {
    reportByDay.set(String(r.day), Number(r.resolved_count || 0));
  }

  const dailyMap = new Map<string, DailyActivityPoint>();
  const startUtcMs = Date.parse(`${fromDate}T00:00:00Z`);
  for (let i = 0; i < periodDays; i++) {
    const key = new Date(startUtcMs + i * 86400000).toISOString().slice(0, 10);
    dailyMap.set(key, {
      date: key,
      shiftHours: 0,
      reportsResolved: reportByDay.get(key) || 0,
      activeStaff: 0,
    });
  }

  for (const r of dailyShiftRows) {
    const key = String(r.day);
    const existing = dailyMap.get(key);
    if (existing) {
      existing.shiftHours = Number(r.shift_hours || 0);
      existing.activeStaff = Number(r.active_staff || 0);
    }
  }

  // 6. Shift logs strictly within the selected date range (up to 500 entries)
  const [shiftCountRows] = await db.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS cnt FROM lumora_staff_shifts WHERE clock_in_at >= ? AND clock_in_at <= ?`,
    [rangeStartSql, rangeEndSql]
  );
  const totalShiftsInRange = Number(shiftCountRows[0]?.cnt || 0);

  const [recentShifts] = await db.query<RowDataPacket[]>(
    `SELECT id, discord_id, staff_name, staff_role, citizenid, server_id, clock_in_at, clock_out_at,
            CASE
              WHEN clock_out_at IS NULL THEN GREATEST(duration_sec, TIMESTAMPDIFF(SECOND, clock_in_at, CURRENT_TIMESTAMP))
              ELSE duration_sec
            END AS live_duration_sec,
            end_reason
     FROM lumora_staff_shifts
     WHERE clock_in_at >= ? AND clock_in_at <= ?
     ORDER BY clock_in_at DESC
     LIMIT 500`,
    [rangeStartSql, rangeEndSql]
  );

  const totalHoursAll = Number(
    staffList.reduce((acc, s) => acc + s.totalShiftHours, 0).toFixed(2)
  );
  const totalReportsResolved = staffList.reduce((acc, s) => acc + s.reportsResolved, 0);
  const onShiftCount = staffList.filter((s) => s.isOnShift).length;
  const avgKpiScore =
    staffList.length > 0
      ? Math.round(staffList.reduce((acc, s) => acc + s.kpiScore, 0) / staffList.length)
      : 0;
  const targetMetCount = staffList.filter((s) => s.kpiScore >= config.tierAMinScore).length;

  return {
    periodDays,
    fromDate,
    toDate,
    isCustomRange,
    totalShiftsInRange,
    config,
    summary: {
      onShiftCount,
      totalTrackedStaff: staffList.length,
      totalShiftHours: totalHoursAll,
      totalReportsResolved,
      avgKpiScore,
      targetMetCount,
      totalEstimatedPayrollIdr: staffList.reduce((acc, s) => acc + s.estimatedPayrollIdr, 0),
    },
    staff: staffList,
    dailyTrend: Array.from(dailyMap.values()),
    recentShifts: recentShifts.map((s) => ({
      id: Number(s.id),
      discordId: String(s.discord_id),
      staffName: String(s.staff_name),
      staffRole: s.staff_role as StaffRole,
      citizenid: s.citizenid ? String(s.citizenid) : null,
      serverId: s.server_id ? Number(s.server_id) : null,
      clockInAt: new Date(s.clock_in_at).toISOString(),
      clockOutAt: s.clock_out_at ? new Date(s.clock_out_at).toISOString() : null,
      durationSec: Math.max(0, Number(s.live_duration_sec || 0)),
      endReason: String(s.end_reason || 'active'),
    })),
  };
}
