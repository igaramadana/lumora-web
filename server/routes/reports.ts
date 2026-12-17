import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2';
import { getDbPool } from '../db/pool.js';
import { requireStaff, type AuthedRequest } from '../middleware/auth.js';
import { fivemBridge } from '../services/fivemBridge.js';

const router = Router();
router.use(requireStaff);

router.get('/', async (req, res) => {
  try {
    const status = String(req.query.status || 'all');
    const category = String(req.query.category || 'all');
    const search = String(req.query.q || '').trim().toLowerCase();
    const db = getDbPool();

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT r.*,
              (SELECT COUNT(*) FROM report_messages m WHERE m.report_id = r.id) AS message_count
       FROM reports r
       ORDER BY
         CASE r.status WHEN 'open' THEN 0 WHEN 'claimed' THEN 1 ELSE 2 END ASC,
         r.priority DESC,
         r.updated_at DESC
       LIMIT 200`
    );

    const reports = rows
      .map((r) => {
        const online = fivemBridge.isPlayerOnline(String(r.player_id));
        return {
          id: Number(r.id),
          playerId: String(r.player_id),
          playerName: String(r.player_name),
          playerOnline: Boolean(online),
          playerServerId: online?.source ?? null,
          subject: String(r.subject),
          category: String(r.category),
          description: String(r.description || ''),
          status: String(r.status || 'open') as 'open' | 'claimed' | 'resolved',
          claimedBy: r.claimed_by ? String(r.claimed_by) : null,
          claimedByName: r.claimed_by_name ? String(r.claimed_by_name) : null,
          priority: Number(r.priority ?? 1),
          playerCoords: r.player_coords ? String(r.player_coords) : null,
          messageCount: Number(r.message_count || 0),
          createdAt: new Date(r.created_at).toISOString(),
          updatedAt: new Date(r.updated_at).toISOString(),
          resolvedAt: r.resolved_at ? new Date(r.resolved_at).toISOString() : null,
        };
      })
      .filter((r) => {
        if (status !== 'all' && r.status !== status) return false;
        if (category !== 'all' && r.category !== category) return false;
        if (search) {
          const hay = `#${r.id} ${r.subject} ${r.playerName} ${r.playerId} ${r.description}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

    res.json({
      ok: true,
      bridgeConnected: fivemBridge.connected,
      counts: {
        all: rows.length,
        open: rows.filter((r) => r.status === 'open').length,
        claimed: rows.filter((r) => r.status === 'claimed').length,
        resolved: rows.filter((r) => r.status === 'resolved').length,
      },
      reports,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid report ID.' });
      return;
    }

    const db = getDbPool();
    const [reportRows] = await db.query<RowDataPacket[]>(
      `SELECT r.*,
              (SELECT COUNT(*) FROM report_messages m WHERE m.report_id = r.id) AS message_count
       FROM reports r
       WHERE r.id = ? LIMIT 1`,
      [id]
    );

    const row = reportRows[0];
    if (!row) {
      res.status(404).json({ ok: false, error: 'Report not found.' });
      return;
    }

    const [messages] = await db.query<RowDataPacket[]>(
      `SELECT id, report_id, sender_id, sender_name, sender_type, message, image_url, message_type, audio_url, audio_duration, created_at
       FROM report_messages
       WHERE report_id = ?
       ORDER BY id ASC
       LIMIT 250`,
      [id]
    );

    const [reportNotes] = await db.query<RowDataPacket[]>(
      `SELECT id, report_id, admin_id, admin_name, note, created_at
       FROM report_notes
       WHERE report_id = ?
       ORDER BY id DESC
       LIMIT 50`,
      [id]
    );

    const [playerNotes] = await db.query<RowDataPacket[]>(
      `SELECT id, player_id, admin_id, admin_name, note, created_at
       FROM player_notes
       WHERE player_id = ?
       ORDER BY id DESC
       LIMIT 50`,
      [row.player_id]
    );

    const [playerHistory] = await db.query<RowDataPacket[]>(
      `SELECT id, subject, category, status, priority, created_at, resolved_at
       FROM reports
       WHERE player_id = ?
       ORDER BY id DESC
       LIMIT 20`,
      [row.player_id]
    );

    const [idRows] = await db.query<RowDataPacket[]>(
      'SELECT license, steam, discord, fivem FROM player_identifiers WHERE player_id = ? LIMIT 1',
      [row.player_id]
    );

    const online = fivemBridge.isPlayerOnline(String(row.player_id));
    res.json({
      ok: true,
      report: {
        id: Number(row.id),
        playerId: String(row.player_id),
        playerName: String(row.player_name),
        playerOnline: Boolean(online),
        playerServerId: online?.source ?? null,
        subject: String(row.subject),
        category: String(row.category),
        description: String(row.description || ''),
        status: String(row.status),
        claimedBy: row.claimed_by ? String(row.claimed_by) : null,
        claimedByName: row.claimed_by_name ? String(row.claimed_by_name) : null,
        priority: Number(row.priority ?? 1),
        playerCoords: row.player_coords ? String(row.player_coords) : null,
        messageCount: Number(row.message_count || 0),
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString(),
        resolvedAt: row.resolved_at ? new Date(row.resolved_at).toISOString() : null,
      },
      messages: messages.map((m) => ({
        id: Number(m.id),
        reportId: Number(m.report_id),
        senderId: String(m.sender_id),
        senderName: String(m.sender_name),
        senderType: String(m.sender_type) as 'player' | 'admin' | 'system',
        message: String(m.message),
        imageUrl: m.image_url ? String(m.image_url) : null,
        createdAt: new Date(m.created_at).toISOString(),
      })),
      reportNotes: reportNotes.map((n) => ({
        id: Number(n.id),
        adminId: String(n.admin_id),
        adminName: String(n.admin_name),
        note: String(n.note),
        createdAt: new Date(n.created_at).toISOString(),
      })),
      playerNotes: playerNotes.map((n) => ({
        id: Number(n.id),
        adminId: String(n.admin_id),
        adminName: String(n.admin_name),
        note: String(n.note),
        createdAt: new Date(n.created_at).toISOString(),
      })),
      playerHistory: playerHistory.map((h) => ({
        id: Number(h.id),
        subject: String(h.subject),
        category: String(h.category),
        status: String(h.status),
        priority: Number(h.priority ?? 1),
        createdAt: new Date(h.created_at).toISOString(),
      })),
      playerIdentifiers: idRows[0] || {},
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

const replySchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty').max(1000),
});

router.post('/:id/reply', async (req: AuthedRequest, res) => {
  try {
    const reportId = Number(req.params.id);
    const parsed = replySchema.safeParse(req.body);
    if (!Number.isInteger(reportId) || reportId <= 0 || !parsed.success) {
      res.status(400).json({ ok: false, error: parsed.success ? 'Invalid ID' : parsed.error.issues[0]?.message });
      return;
    }

    const adminName = req.user!.globalName || req.user!.username;
    const adminId = `discord:${req.user!.discordId}`;

    // Primary path: deliver live into FiveM via WebSocket Bridge (triggers player ox_lib notify + sound + NUI chat)
    if (fivemBridge.connected) {
      const result = await fivemBridge.sendCommand('reply_report', {
        reportId,
        message: parsed.data.message,
        adminName,
        adminId,
      });
      if (result.ok) {
        res.json({ ok: true, deliveredVia: 'bridge', message: result.message });
        return;
      }
    }

    // Fallback when FiveM server is offline: write directly to MySQL so reply is preserved when player returns
    const db = getDbPool();
    const displayStaff = `${adminName} [Web]`;
    const [insertRes] = await db.query(
      `INSERT INTO report_messages (report_id, sender_id, sender_name, sender_type, message, message_type)
       VALUES (?, ?, ?, 'admin', ?, 'text')`,
      [reportId, adminId, displayStaff, parsed.data.message]
    );
    await db.query('UPDATE reports SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [reportId]);

    const msgObj = {
      id: Number((insertRes as { insertId?: number }).insertId || 0),
      reportId,
      senderId: adminId,
      senderName: displayStaff,
      senderType: 'admin' as const,
      message: parsed.data.message,
      imageUrl: null,
      createdAt: new Date().toISOString(),
    };
    fivemBridge.broadcastPanel('report:message', msgObj);
    res.json({ ok: true, deliveredVia: 'database', message: msgObj });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

const statusSchema = z.object({
  status: z.enum(['open', 'claimed', 'resolved']),
});

router.post('/:id/status', async (req: AuthedRequest, res) => {
  try {
    const reportId = Number(req.params.id);
    const parsed = statusSchema.safeParse(req.body);
    if (!Number.isInteger(reportId) || reportId <= 0 || !parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid report status.' });
      return;
    }

    const adminName = req.user!.globalName || req.user!.username;
    const adminId = `discord:${req.user!.discordId}`;

    if (fivemBridge.connected) {
      const result = await fivemBridge.sendCommand('update_status', {
        reportId,
        status: parsed.data.status,
        adminName,
        adminId,
      });
      if (result.ok) {
        res.json({ ok: true, deliveredVia: 'bridge', report: result.report });
        return;
      }
    }

    const db = getDbPool();
    if (parsed.data.status === 'claimed') {
      await db.query(
        `UPDATE reports SET status = 'claimed', claimed_by = ?, claimed_by_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [adminId, `${adminName} [Web]`, reportId]
      );
    } else if (parsed.data.status === 'resolved') {
      await db.query(
        `UPDATE reports SET status = 'resolved', resolved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [reportId]
      );
    } else {
      await db.query(
        `UPDATE reports SET status = 'open', claimed_by = NULL, claimed_by_name = NULL, resolved_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [reportId]
      );
    }

    fivemBridge.broadcastPanel('report:updated', { id: reportId, status: parsed.data.status });
    res.json({ ok: true, deliveredVia: 'database' });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

const noteSchema = z.object({
  scope: z.enum(['report', 'player']).default('report'),
  note: z.string().trim().min(1, 'Note cannot be empty').max(1000),
  playerId: z.string().optional(),
});

router.post('/:id/notes', async (req: AuthedRequest, res) => {
  try {
    const reportId = Number(req.params.id);
    const parsed = noteSchema.safeParse(req.body);
    if (!Number.isInteger(reportId) || reportId <= 0 || !parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid note payload.' });
      return;
    }

    const db = getDbPool();
    const adminId = `discord:${req.user!.discordId}`;
    const adminName = `${req.user!.globalName || req.user!.username} [Web]`;

    if (parsed.data.scope === 'player') {
      const targetPlayerId = parsed.data.playerId;
      if (!targetPlayerId) {
        res.status(400).json({ ok: false, error: 'playerId is required for player notes.' });
        return;
      }
      await db.query(
        'INSERT INTO player_notes (player_id, admin_id, admin_name, note) VALUES (?, ?, ?, ?)',
        [targetPlayerId, adminId, adminName, parsed.data.note]
      );
    } else {
      await db.query(
        'INSERT INTO report_notes (report_id, admin_id, admin_name, note) VALUES (?, ?, ?, ?)',
        [reportId, adminId, adminName, parsed.data.note]
      );
    }

    res.status(201).json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

const playerActionSchema = z.object({
  action: z.enum(['notify_player', 'kick_player']),
  identifier: z.string().min(1),
  message: z.string().trim().min(1).max(300),
});

router.post('/:id/player-action', async (req: AuthedRequest, res) => {
  try {
    const parsed = playerActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid player action payload.' });
      return;
    }

    if (parsed.data.action === 'kick_player' && req.user!.staffRole === 'helper') {
      res.status(403).json({ ok: false, error: 'Helper role does not have permission to kick players.' });
      return;
    }

    const result = await fivemBridge.sendCommand(parsed.data.action, {
      identifier: parsed.data.identifier,
      message: parsed.data.message,
      reason: parsed.data.message,
      type: 'info',
    });

    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || 'Failed to deliver command to FiveM.' });
      return;
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

export default router;
