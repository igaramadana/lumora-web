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

export interface KpiRangeOptions {
  days?: number;
  from?: string;
  to?: string;
  includeRecentShifts?: boolean;
}

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const CACHE_FRESH_MS = 60_000;
const CACHE_STALE_MAX_MS = 10 * 60_000;

// Lightweight in-memory caches & in-flight deduplication to avoid hammering remote MariaDB
let cachedKpiConfig: { value: KpiConfig; expiresAt: number } | null = null;
const cachedIdentifierMap = new Map<string, { discord: string | null; expiresAt: number }>();
const cachedAnalytics = new Map<
  string,
  { value: Awaited<ReturnType<typeof computeStaffKpiAnalytics>>; freshUntil: number; staleUntil: number }
>();
const inFlightAnalytics = new Map<
  string,
  Promise<Awaited<ReturnType<typeof computeStaffKpiAnalytics>>>
>();

export function invalidateKpiCaches(): void {
  cachedKpiConfig = null;
  cachedAnalytics.clear();
}

export async function getKpiConfig(): Promise<KpiConfig> {
  if (cachedKpiConfig && cachedKpiConfig.expiresAt > Date.now()) {
    return cachedKpiConfig.value;
  }
  const db = getDbPool();
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT * FROM lumora_kpi_config WHERE id = 1 LIMIT 1'
  );
  const r = rows[0];
  const cfg: KpiConfig = {
    targetWeeklyHours: Number(r?.target_weekly_hours ?? 14),
    targetWeeklyReports: Number(r?.target_weekly_reports ?? 15),
    weightHours: Number(r?.weight_hours ?? 50),
    weightReports: Number(r?.weight_reports ?? 35),
    weightConsistency: Number(r?.weight_consistency ?? 15),
    tierAMinScore: Number(r?.tier_a_min_score ?? 85),
    tierBMinScore: Number(r?.tier_b_min_score ?? 65),
    basePayrollIdr: Number(r?.base_payroll_idr ?? 0),
  };
  cachedKpiConfig = { value: cfg, expiresAt: Date.now() + 60_000 };
  return cfg;
}

/**
 * Resolves only the specific non-discord player_id values referenced by staff reports/replies
 * (typically 10-25 rows, <1 KB) instead of downloading the entire player_identifiers table.
 */
async function resolveIdentifiersToDiscord(rawIds: Iterable<string>): Promise<Map<string, string>> {
  const now = Date.now();
  const result = new Map<string, string>();
  const missing: string[] = [];

  for (const raw of rawIds) {
    if (!raw || raw.startsWith('discord:') || /^\d{17,22}$/.test(raw)) continue;
    const hit = cachedIdentifierMap.get(raw);
    if (hit && hit.expiresAt > now) {
      if (hit.discord) result.set(raw, hit.discord);
    } else {
      missing.push(raw);
    }
  }

  if (missing.length > 0) {
    const db = getDbPool();
    const placeholders = missing.map(() => '?').join(',');
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT player_id, discord FROM player_identifiers WHERE player_id IN (${placeholders}) AND discord IS NOT NULL`,
      missing
    );
    const found = new Set<string>();
    for (const r of rows) {
      const pid = String(r.player_id);
      const clean = String(r.discord).replace(/^discord:/, '');
      if (clean) {
        found.add(pid);
        result.set(pid, clean);
        cachedIdentifierMap.set(pid, { discord: clean, expiresAt: now + 15 * 60_000 });
      }
    }
    for (const pid of missing) {
      if (!found.has(pid)) {
        cachedIdentifierMap.set(pid, { discord: null, expiresAt: now + 5 * 60_000 });
      }
    }
  }

  return result;
}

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

async function computeStaffKpiAnalytics(
  range: ReturnType<typeof resolveKpiRange>,
  includeRecentShifts = true
) {
  const { fromDate, toDate, rangeStartSql, rangeEndSql, periodDays, isCustomRange } = range;

  const db = getDbPool();

  // Execute compact SQL-aggregated queries SEQUENTIALLY on one warm compressed socket.
  // Avoids opening 5 simultaneous TCP connections across cross-region NAT/DDoS shaping
  // and keeps each response to ~1-2 KB (~1 TCP packet with zlib compression).
  const config = await getKpiConfig();

  const [staffShiftRows] = await db.query<RowDataPacket[]>(
    `SELECT
       discord_id,
       SUBSTRING_INDEX(GROUP_CONCAT(staff_name ORDER BY clock_in_at DESC SEPARATOR '|||'), '|||', 1) AS staff_name,
       SUBSTRING_INDEX(GROUP_CONCAT(staff_role ORDER BY clock_in_at DESC SEPARATOR '|||'), '|||', 1) AS staff_role,
       COUNT(*) AS shift_count,
       COUNT(DISTINCT DATE_FORMAT(clock_in_at, '%Y-%m-%d')) AS active_days,
       SUM(
         CASE
           WHEN clock_out_at IS NULL THEN GREATEST(duration_sec, TIMESTAMPDIFF(SECOND, clock_in_at, CURRENT_TIMESTAMP))
           ELSE duration_sec
         END
       ) AS total_sec,
       MAX(CASE WHEN clock_out_at IS NULL THEN clock_in_at ELSE NULL END) AS active_started_at
     FROM lumora_staff_shifts
     WHERE clock_in_at >= ? AND clock_in_at <= ?
     GROUP BY discord_id`,
    [rangeStartSql, rangeEndSql]
  );

  const [dailyShiftRows] = await db.query<RowDataPacket[]>(
    `SELECT
       DATE_FORMAT(clock_in_at, '%Y-%m-%d') AS day_key,
       SUM(
         CASE
           WHEN clock_out_at IS NULL THEN GREATEST(duration_sec, TIMESTAMPDIFF(SECOND, clock_in_at, CURRENT_TIMESTAMP))
           ELSE duration_sec
         END
       ) AS total_sec,
       COUNT(DISTINCT discord_id) AS active_staff,
       COUNT(*) AS shift_count
     FROM lumora_staff_shifts
     WHERE clock_in_at >= ? AND clock_in_at <= ?
     GROUP BY day_key`,
    [rangeStartSql, rangeEndSql]
  );

  const [reportStaffRows] = await db.query<RowDataPacket[]>(
    `SELECT
       claimed_by,
       COUNT(*) AS claimed_cnt,
       SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved_cnt,
       SUM(
         CASE
           WHEN status = 'resolved' AND created_at IS NOT NULL AND resolved_at IS NOT NULL
                AND TIMESTAMPDIFF(SECOND, created_at, resolved_at) BETWEEN 0 AND 604800
           THEN TIMESTAMPDIFF(SECOND, created_at, resolved_at)
           ELSE 0
         END
       ) AS resolve_sec_sum,
       SUM(
         CASE
           WHEN status = 'resolved' AND created_at IS NOT NULL AND resolved_at IS NOT NULL
                AND TIMESTAMPDIFF(SECOND, created_at, resolved_at) BETWEEN 0 AND 604800
           THEN 1
           ELSE 0
         END
       ) AS resolve_samples
     FROM reports
     WHERE updated_at >= ? AND updated_at <= ? AND claimed_by IS NOT NULL
     GROUP BY claimed_by`,
    [rangeStartSql, rangeEndSql]
  );

  const [reportDayRows] = await db.query<RowDataPacket[]>(
    `SELECT DATE_FORMAT(resolved_at, '%Y-%m-%d') AS resolved_day, COUNT(*) AS cnt
     FROM reports
     WHERE status = 'resolved' AND resolved_at >= ? AND resolved_at <= ?
     GROUP BY resolved_day`,
    [rangeStartSql, rangeEndSql]
  );

  const [replyRows] = await db.query<RowDataPacket[]>(
    `SELECT sender_id, COUNT(*) AS cnt
     FROM report_messages
     WHERE sender_type = 'admin'
       AND created_at >= ? AND created_at <= ?
     GROUP BY sender_id`,
    [rangeStartSql, rangeEndSql]
  );

  let recentShiftRows: RowDataPacket[] = [];
  if (includeRecentShifts) {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT id, discord_id, staff_name, staff_role, citizenid, server_id, clock_in_at, clock_out_at,
              CASE
                WHEN clock_out_at IS NULL THEN GREATEST(duration_sec, TIMESTAMPDIFF(SECOND, clock_in_at, CURRENT_TIMESTAMP))
                ELSE duration_sec
              END AS live_duration_sec,
              end_reason
       FROM lumora_staff_shifts
       WHERE clock_in_at >= ? AND clock_in_at <= ?
       ORDER BY clock_in_at DESC
       LIMIT 120`,
      [rangeStartSql, rangeEndSql]
    );
    recentShiftRows = rows;
  }

  const rawIdentifiersToResolve = new Set<string>();
  for (const r of reportStaffRows) {
    if (r.claimed_by) rawIdentifiersToResolve.add(String(r.claimed_by));
  }
  for (const r of replyRows) {
    if (r.sender_id) rawIdentifiersToResolve.add(String(r.sender_id));
  }
  const identifierToDiscord = await resolveIdentifiersToDiscord(rawIdentifiersToResolve);

  const periodFactor = periodDays / 7;
  const targetPeriodHours = Math.max(1, config.targetWeeklyHours * periodFactor);
  const targetPeriodReports = Math.max(1, config.targetWeeklyReports * periodFactor);
  const targetActiveDays = Math.max(1, Math.min(periodDays, Math.round(5 * periodFactor)));

  // 1. Map SQL-aggregated shifts per staff and per day
  const staffAggList = staffShiftRows.map((s) => ({
    discordId: String(s.discord_id),
    staffName: String(s.staff_name || s.discord_id),
    staffRole: (String(s.staff_role || 'helper') as StaffRole),
    totalSec: Math.max(0, Number(s.total_sec || 0)),
    shiftCount: Number(s.shift_count || 0),
    activeDays: Number(s.active_days || 0),
    activeStartedAt: s.active_started_at ? new Date(s.active_started_at).toISOString() : null,
  }));

  const dailyShiftMap = new Map<string, { totalSec: number; activeStaff: number }>();
  let totalShiftsInRange = 0;
  for (const d of dailyShiftRows) {
    const key = String(d.day_key);
    dailyShiftMap.set(key, {
      totalSec: Math.max(0, Number(d.total_sec || 0)),
      activeStaff: Number(d.active_staff || 0),
    });
    totalShiftsInRange += Number(d.shift_count || 0);
  }

  // 2. Map SQL-aggregated reports per staff and resolved counts per day
  const reportStats = new Map<
    string,
    { claimed: number; resolved: number; resolveMinutesTotal: number; resolveSamples: number }
  >();
  for (const r of reportStaffRows) {
    if (!r.claimed_by) continue;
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
    bucket.claimed += Number(r.claimed_cnt || 0);
    bucket.resolved += Number(r.resolved_cnt || 0);
    bucket.resolveMinutesTotal += Number(r.resolve_sec_sum || 0) / 60;
    bucket.resolveSamples += Number(r.resolve_samples || 0);
    reportStats.set(discordKey, bucket);
  }

  const reportByDay = new Map<string, number>();
  for (const r of reportDayRows) {
    if (!r.resolved_day) continue;
    const dayKey = String(r.resolved_day);
    if (dayKey >= fromDate && dayKey <= toDate) {
      reportByDay.set(dayKey, Number(r.cnt || 0));
    }
  }

  // 3. Admin reply counts per staff
  const replyMap = new Map<string, number>();
  for (const r of replyRows) {
    const rawSender = String(r.sender_id);
    const key = rawSender.startsWith('discord:')
      ? rawSender.replace(/^discord:/, '')
      : identifierToDiscord.get(rawSender) || rawSender;
    replyMap.set(key, (replyMap.get(key) || 0) + Number(r.cnt || 0));
  }

  // 4. Build scored staff list
  const totalWeight = Math.max(
    1,
    config.weightHours + config.weightReports + config.weightConsistency
  );

  const staffList: StaffKpiRow[] = staffAggList.map((agg) => {
    const totalHours = Number((agg.totalSec / 3600).toFixed(2));
    const activeDays = agg.activeDays;
    const rStats = reportStats.get(agg.discordId) || {
      claimed: 0,
      resolved: 0,
      resolveMinutesTotal: 0,
      resolveSamples: 0,
    };

    const hoursScore = Math.min(100, Math.round((totalHours / targetPeriodHours) * 100));
    const reportsScore = Math.min(100, Math.round((rStats.resolved / targetPeriodReports) * 100));
    const consistencyScore = Math.min(100, Math.round((activeDays / targetActiveDays) * 100));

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
      discordId: agg.discordId,
      staffName: agg.staffName,
      staffRole: agg.staffRole,
      isOnShift: Boolean(agg.activeStartedAt),
      activeShiftStartedAt: agg.activeStartedAt,
      totalShiftSec: agg.totalSec,
      totalShiftHours: totalHours,
      shiftCount: agg.shiftCount,
      activeDays,
      reportsClaimed: rStats.claimed,
      reportsResolved: rStats.resolved,
      avgResolveMinutes:
        rStats.resolveSamples > 0
          ? Number((rStats.resolveMinutesTotal / rStats.resolveSamples).toFixed(1))
          : null,
      webRepliesCount: replyMap.get(agg.discordId) || 0,
      hoursScore,
      reportsScore,
      consistencyScore,
      kpiScore,
      payrollTier,
      estimatedPayrollIdr,
    };
  });

  staffList.sort((a, b) => b.kpiScore - a.kpiScore || b.totalShiftSec - a.totalShiftSec);

  // 5. Daily activity trend points across [fromDate..toDate]
  const dailyTrend: DailyActivityPoint[] = [];
  const startUtcMs = Date.parse(`${fromDate}T00:00:00Z`);
  for (let i = 0; i < periodDays; i++) {
    const key = new Date(startUtcMs + i * 86400000).toISOString().slice(0, 10);
    const dayShift = dailyShiftMap.get(key);
    dailyTrend.push({
      date: key,
      shiftHours: Number(((dayShift?.totalSec || 0) / 3600).toFixed(2)),
      reportsResolved: reportByDay.get(key) || 0,
      activeStaff: dayShift?.activeStaff || 0,
    });
  }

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
    dailyTrend,
    recentShifts: recentShiftRows.map((s) => ({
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

export async function buildStaffKpiAnalytics(input: number | KpiRangeOptions) {
  const opts: KpiRangeOptions = typeof input === 'number' ? { days: input } : input;
  const includeRecentShifts = opts.includeRecentShifts !== false;
  const range = resolveKpiRange(opts);
  const cacheKey = `${range.fromDate}|${range.toDate}|${range.isCustomRange ? 'c' : 'p'}|${includeRecentShifts ? 'full' : 'lb'}`;
  const now = Date.now();
  const cached = cachedAnalytics.get(cacheKey);
  if (cached && cached.freshUntil > now) {
    return cached.value;
  }

  // If a full KPI payload is already fresh for this exact range, Staff Leaderboard can reuse it immediately!
  if (!includeRecentShifts) {
    const fullCached = cachedAnalytics.get(`${range.fromDate}|${range.toDate}|${range.isCustomRange ? 'c' : 'p'}|full`);
    if (fullCached && fullCached.freshUntil > now) {
      return fullCached.value;
    }
  }

  const existing = inFlightAnalytics.get(cacheKey);
  if (existing) {
    return existing;
  }

  const pending = computeStaffKpiAnalytics(range, includeRecentShifts)
    .then((result) => {
      const doneAt = Date.now();
      cachedAnalytics.set(cacheKey, {
        value: result,
        freshUntil: doneAt + CACHE_FRESH_MS,
        staleUntil: doneAt + CACHE_STALE_MAX_MS,
      });
      if (cachedAnalytics.size > 30) {
        const oldestKey = cachedAnalytics.keys().next().value;
        if (oldestKey) cachedAnalytics.delete(oldestKey);
      }
      return result;
    })
    .catch((err) => {
      // Serve last known good snapshot if remote DB experiences a brief trans-region hiccup
      if (cached && cached.staleUntil > Date.now()) {
        console.warn('[staff-kpi] Refresh failed, serving stale snapshot:', (err as Error).message);
        return cached.value;
      }
      throw err;
    })
    .finally(() => {
      inFlightAnalytics.delete(cacheKey);
    });

  inFlightAnalytics.set(cacheKey, pending);
  return pending;
}
