import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2';
import { getDbPool } from '../db/pool.js';
import { requireStaff, requireSuperadmin, type AuthedRequest } from '../middleware/auth.js';
import {
  buildStaffKpiAnalytics,
  invalidateKpiCaches,
  resolveKpiRange,
} from '../services/staffKpi.js';
import { getStaffLeaderboard } from '../services/leaderboards.js';
import { fivemBridge } from '../services/fivemBridge.js';

const router = Router();
router.use(requireStaff);

router.get('/my-shift', async (req: AuthedRequest, res) => {
  try {
    const discordId = req.user!.discordId;
    const db = getDbPool();

    const [shifts] = await db.query<RowDataPacket[]>(
      `SELECT id, staff_name, staff_role, citizenid, server_id, clock_in_at, clock_out_at,
              CASE
                WHEN clock_out_at IS NULL THEN GREATEST(duration_sec, TIMESTAMPDIFF(SECOND, clock_in_at, CURRENT_TIMESTAMP))
                ELSE duration_sec
              END AS live_duration_sec,
              end_reason
       FROM lumora_staff_shifts
       WHERE discord_id = ?
       ORDER BY clock_in_at DESC
       LIMIT 40`,
      [discordId]
    );

    const [weekSummary] = await db.query<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS shift_count,
         COALESCE(SUM(
           CASE
             WHEN clock_out_at IS NULL THEN GREATEST(duration_sec, TIMESTAMPDIFF(SECOND, clock_in_at, CURRENT_TIMESTAMP))
             ELSE duration_sec
           END
         ), 0) AS total_sec
       FROM lumora_staff_shifts
       WHERE discord_id = ? AND clock_in_at >= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 7 DAY)`,
      [discordId]
    );

    const [reportSummary] = await db.query<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS total_claimed,
         SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS total_resolved
       FROM reports
       WHERE claimed_by IN (?, ?)
         AND updated_at >= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 7 DAY)`,
      [discordId, `discord:${discordId}`]
    );

    const activeShift = shifts.find((s) => s.clock_out_at === null) || null;
    res.json({
      ok: true,
      bridgeConnected: fivemBridge.connected,
      activeShift: activeShift
        ? {
            id: Number(activeShift.id),
            clockInAt: new Date(activeShift.clock_in_at).toISOString(),
            durationSec: Math.max(0, Number(activeShift.live_duration_sec || 0)),
            serverId: activeShift.server_id ? Number(activeShift.server_id) : null,
          }
        : null,
      weekly: {
        shiftCount: Number(weekSummary[0]?.shift_count || 0),
        totalSec: Number(weekSummary[0]?.total_sec || 0),
        reportsClaimed: Number(reportSummary[0]?.total_claimed || 0),
        reportsResolved: Number(reportSummary[0]?.total_resolved || 0),
      },
      history: shifts.map((s) => ({
        id: Number(s.id),
        staffName: String(s.staff_name),
        staffRole: String(s.staff_role),
        serverId: s.server_id ? Number(s.server_id) : null,
        clockInAt: new Date(s.clock_in_at).toISOString(),
        clockOutAt: s.clock_out_at ? new Date(s.clock_out_at).toISOString() : null,
        durationSec: Math.max(0, Number(s.live_duration_sec || 0)),
        endReason: String(s.end_reason || 'active'),
      })),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

// All Staff: Staff Leaderboard (no sensitive payroll IDR figures exposed here)
router.get('/leaderboard', async (req, res) => {
  try {
    const daysParam = req.query.days !== undefined ? Number(req.query.days) : 30;
    const rawSort = String(req.query.sort || 'kpi');
    const sortBy = rawSort === 'hours' || rawSort === 'reports' ? rawSort : 'kpi';
    const data = await getStaffLeaderboard(daysParam, sortBy);
    res.json({ ok: true, ...data });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

// Superadmin: KPI & Payroll Analytics (supports preset `days` OR custom `from` & `to` YYYY-MM-DD)
router.get('/kpi', requireSuperadmin, async (req, res) => {
  try {
    const from = typeof req.query.from === 'string' ? req.query.from.trim() : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to.trim() : undefined;
    const days = Number(req.query.days || 7);
    const analytics = await buildStaffKpiAnalytics({ days, from, to });
    res.json({
      ok: true,
      bridge: {
        connected: fivemBridge.connected,
        playerCount: fivemBridge.playerCount,
        onlineStaffCount: fivemBridge.onlinePlayers.filter((p) => p.isAdmin).length,
      },
      ...analytics,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

const kpiConfigSchema = z.object({
  targetWeeklyHours: z.coerce.number().min(1).max(168),
  targetWeeklyReports: z.coerce.number().int().min(1).max(500),
  weightHours: z.coerce.number().int().min(0).max(100),
  weightReports: z.coerce.number().int().min(0).max(100),
  weightConsistency: z.coerce.number().int().min(0).max(100),
  tierAMinScore: z.coerce.number().int().min(50).max(100),
  tierBMinScore: z.coerce.number().int().min(10).max(95),
  basePayrollIdr: z.coerce.number().int().min(0).max(100000000),
});

router.put('/kpi/config', requireSuperadmin, async (req: AuthedRequest, res) => {
  try {
    const parsed = kpiConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid KPI configuration.' });
      return;
    }

    const d = parsed.data;
    if (d.weightHours + d.weightReports + d.weightConsistency !== 100) {
      res.status(400).json({ ok: false, error: 'Total weights (Shift Hours + Reports + Consistency) must equal 100%.' });
      return;
    }

    const db = getDbPool();
    await db.query(
      `UPDATE lumora_kpi_config
       SET target_weekly_hours = ?, target_weekly_reports = ?,
           weight_hours = ?, weight_reports = ?, weight_consistency = ?,
           tier_a_min_score = ?, tier_b_min_score = ?, base_payroll_idr = ?,
           updated_by = ?
       WHERE id = 1`,
      [
        d.targetWeeklyHours,
        d.targetWeeklyReports,
        d.weightHours,
        d.weightReports,
        d.weightConsistency,
        d.tierAMinScore,
        d.tierBMinScore,
        d.basePayrollIdr,
        req.user!.globalName || req.user!.username,
      ]
    );

    invalidateKpiCaches();
    res.json({ ok: true, config: d });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

// Superadmin: Force close an active shift manually
router.post('/shifts/:id/close', requireSuperadmin, async (req, res) => {
  try {
    const shiftId = Number(req.params.id);
    if (!Number.isInteger(shiftId) || shiftId <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid shift ID.' });
      return;
    }

    const db = getDbPool();
    await db.query(
      `UPDATE lumora_staff_shifts
       SET clock_out_at = CURRENT_TIMESTAMP,
           duration_sec = GREATEST(duration_sec, TIMESTAMPDIFF(SECOND, clock_in_at, CURRENT_TIMESTAMP)),
           end_reason = 'manual'
       WHERE id = ? AND clock_out_at IS NULL`,
      [shiftId]
    );

    invalidateKpiCaches();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

// Superadmin: Export Payroll KPI Summary as CSV
router.get('/kpi/export', requireSuperadmin, async (req, res) => {
  try {
    const from = typeof req.query.from === 'string' ? req.query.from.trim() : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to.trim() : undefined;
    const days = Number(req.query.days || 30);
    const analytics = await buildStaffKpiAnalytics({ days, from, to });

    const headers = [
      'Date Range',
      'Discord ID',
      'Staff Name',
      'Role',
      'Total Shift Hours',
      'Shift Count',
      'Active Days',
      'Reports Claimed',
      'Reports Resolved',
      'Avg Resolve (Min)',
      'Admin Replies',
      'KPI Score',
      'Payroll Tier',
      'Estimated Payroll (IDR)',
    ];

    const escapeCsv = (val: string | number | null) => {
      const s = val === null ? '' : String(val);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const rangeLabel = `${analytics.fromDate} to ${analytics.toDate}`;
    const lines = [
      headers.join(','),
      ...analytics.staff.map((s) =>
        [
          rangeLabel,
          s.discordId,
          s.staffName,
          s.staffRole,
          s.totalShiftHours,
          s.shiftCount,
          s.activeDays,
          s.reportsClaimed,
          s.reportsResolved,
          s.avgResolveMinutes ?? '-',
          s.webRepliesCount,
          s.kpiScore,
          s.payrollTier,
          s.estimatedPayrollIdr,
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="lumora-staff-kpi-${analytics.fromDate}_to_${analytics.toDate}.csv"`
    );
    res.send('\uFEFF' + lines.join('\n'));
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

// Superadmin: Export Detailed Shift Logs (Clock-In / Clock-Out) as CSV for Date Range + optional Staff filter
router.get('/kpi/shifts-export', requireSuperadmin, async (req, res) => {
  try {
    const from = typeof req.query.from === 'string' ? req.query.from.trim() : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to.trim() : undefined;
    const days = Number(req.query.days || 30);
    const staffId = typeof req.query.staffId === 'string' ? req.query.staffId.trim() : '';

    const range = resolveKpiRange({ days, from, to });
    const db = getDbPool();

    const params: unknown[] = [range.rangeStartSql, range.rangeEndSql];
    let staffWhere = '';
    if (staffId) {
      staffWhere = ' AND discord_id = ?';
      params.push(staffId);
    }

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT id, discord_id, staff_name, staff_role, citizenid, server_id, clock_in_at, clock_out_at,
              CASE
                WHEN clock_out_at IS NULL THEN GREATEST(duration_sec, TIMESTAMPDIFF(SECOND, clock_in_at, CURRENT_TIMESTAMP))
                ELSE duration_sec
              END AS live_duration_sec,
              end_reason
       FROM lumora_staff_shifts
       WHERE clock_in_at >= ? AND clock_in_at <= ?${staffWhere}
       ORDER BY clock_in_at DESC
       LIMIT 5000`,
      params
    );

    const headers = [
      'Shift ID',
      'Discord ID',
      'Staff Name',
      'Role',
      'Clock-In (ISO)',
      'Clock-Out (ISO)',
      'Duration (Minutes)',
      'Duration (Hours)',
      'End Reason',
    ];

    const escapeCsv = (val: string | number | null) => {
      const s = val === null ? '' : String(val);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const lines = [
      headers.join(','),
      ...rows.map((s) => {
        const sec = Math.max(0, Number(s.live_duration_sec || 0));
        return [
          Number(s.id),
          String(s.discord_id),
          String(s.staff_name),
          String(s.staff_role),
          new Date(s.clock_in_at).toISOString(),
          s.clock_out_at ? new Date(s.clock_out_at).toISOString() : 'Active',
          Number((sec / 60).toFixed(1)),
          Number((sec / 3600).toFixed(2)),
          String(s.end_reason || 'active'),
        ]
          .map(escapeCsv)
          .join(',');
      }),
    ];

    const staffSuffix = staffId ? `-${staffId}` : '';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="lumora-shift-logs-${range.fromDate}_to_${range.toDate}${staffSuffix}.csv"`
    );
    res.send('\uFEFF' + lines.join('\n'));
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

export default router;
