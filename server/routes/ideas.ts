import { Router } from 'express';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { getDbPool } from '../db/pool.js';
import {
  requireAuthenticated,
  requireDevOrFounder,
  type AuthedRequest,
} from '../middleware/auth.js';

const router = Router();

export type PlayerIdeaCategory =
  | 'economy'
  | 'jobs'
  | 'vehicles'
  | 'police_ems'
  | 'gangs_pvp'
  | 'ui_qol'
  | 'other';

export type PlayerIdeaStatus = 'open' | 'planned' | 'in_progress' | 'shipped' | 'declined';

const AREA_FROM_IDEA_CATEGORY: Record<PlayerIdeaCategory, string> = {
  economy: 'Economy',
  jobs: 'Jobs & Careers',
  vehicles: 'Vehicles',
  police_ems: 'Police / EMS',
  gangs_pvp: 'Gangs & PvP',
  ui_qol: 'UI / HUD',
  other: 'General',
};

const optionalPreviewUrl = z
  .string()
  .trim()
  .max(512)
  .nullable()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine(
    (v) => {
      if (!v) return true;
      try {
        const parsed = new URL(v);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Preview link must be a valid http:// or https:// URL.' }
  );

const createIdeaSchema = z.object({
  title: z.string().trim().min(4, 'Idea title must be at least 4 characters').max(160),
  category: z
    .enum(['economy', 'jobs', 'vehicles', 'police_ems', 'gangs_pvp', 'ui_qol', 'other'])
    .default('other'),
  description: z
    .string()
    .trim()
    .min(10, 'Describe your idea in at least 10 characters')
    .max(2500),
  reason: z
    .string()
    .trim()
    .min(10, 'Explain why this idea would improve Lumora Roleplay (min 10 characters)')
    .max(2000),
  previewUrl: optionalPreviewUrl,
});

const reviewIdeaSchema = z.object({
  action: z.enum(['promote', 'status']),
  status: z.enum(['open', 'planned', 'in_progress', 'shipped', 'declined']).optional(),
  staffResponse: z.string().trim().max(1500).optional().default(''),
  initialBoardStatus: z.enum(['backlog', 'todo', 'in_progress']).optional().default('todo'),
  targetVersion: z
    .string()
    .trim()
    .max(32)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

function resolveLiveIdeaStatus(
  storedStatus: string,
  linkedTaskStatus: string | null
): PlayerIdeaStatus {
  if (storedStatus === 'declined') return 'declined';
  if (linkedTaskStatus) {
    if (linkedTaskStatus === 'done') return 'shipped';
    if (linkedTaskStatus === 'in_progress' || linkedTaskStatus === 'testing') return 'in_progress';
    return 'planned';
  }
  if (
    storedStatus === 'open' ||
    storedStatus === 'planned' ||
    storedStatus === 'in_progress' ||
    storedStatus === 'shipped'
  ) {
    return storedStatus;
  }
  return 'open';
}

export function mapIdeaRow(row: RowDataPacket) {
  const linkedTaskStatus = row.linked_task_status ? String(row.linked_task_status) : null;
  return {
    id: Number(row.id),
    title: String(row.title),
    category: String(row.category) as PlayerIdeaCategory,
    description: String(row.description),
    reason: String(row.reason),
    previewUrl: row.preview_url ? String(row.preview_url) : null,
    status: resolveLiveIdeaStatus(String(row.status), linkedTaskStatus),
    staffResponse: row.staff_response ? String(row.staff_response) : null,
    linkedTaskId: row.linked_task_id ? Number(row.linked_task_id) : null,
    linkedTaskStatus,
    authorDiscordId: String(row.author_discord_id),
    authorName: String(row.author_name),
    authorAvatar: row.author_avatar ? String(row.author_avatar) : null,
    authorRole: String(row.author_role || 'member'),
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : null,
    voteCount: Number(row.vote_count || 0),
    hasVoted: Boolean(Number(row.has_voted || 0)),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function queryPlayerIdeas(viewerDiscordId: string | null) {
  const db = getDbPool();
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT
       i.*,
       t.status AS linked_task_status,
       COUNT(DISTINCT v.discord_id) AS vote_count,
       MAX(CASE WHEN v.discord_id = ? THEN 1 ELSE 0 END) AS has_voted
     FROM lumora_player_ideas i
     LEFT JOIN lumora_dev_tasks t ON t.id = i.linked_task_id
     LEFT JOIN lumora_player_idea_votes v ON v.idea_id = i.id
     GROUP BY i.id
     ORDER BY vote_count DESC, i.created_at DESC`,
    [viewerDiscordId || '']
  );

  return rows.map(mapIdeaRow);
}

router.get('/', async (req: AuthedRequest, res) => {
  try {
    const category = String(req.query.category || 'all').toLowerCase();
    const status = String(req.query.status || 'all').toLowerCase();
    const sort = String(req.query.sort || 'votes').toLowerCase();
    const search = String(req.query.q || '').trim().toLowerCase();

    const allIdeas = await queryPlayerIdeas(req.user?.discordId || null);

    const counts = {
      all: allIdeas.length,
      open: 0,
      planned: 0,
      in_progress: 0,
      shipped: 0,
      declined: 0,
    };

    for (const idea of allIdeas) {
      counts[idea.status] += 1;
    }

    let filtered = allIdeas.filter((idea) => {
      if (category !== 'all' && idea.category !== category) return false;
      if (status !== 'all' && idea.status !== status) return false;
      if (search) {
        const hay = `${idea.title} ${idea.description} ${idea.reason} ${idea.authorName}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    if (sort === 'newest') {
      filtered = [...filtered].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }

    res.json({
      ok: true,
      ideas: filtered,
      counts,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.post('/', requireAuthenticated, async (req: AuthedRequest, res) => {
  try {
    const parsed = createIdeaSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'Invalid idea payload.',
      });
      return;
    }

    const db = getDbPool();
    const user = req.user!;

    // Anti-spam cooldown: 1 idea per 60 seconds for non-superadmin users
    if (user.accessTier !== 'superadmin') {
      const [recentRows] = await db.query<RowDataPacket[]>(
        `SELECT id FROM lumora_player_ideas
         WHERE author_discord_id = ? AND created_at > (NOW() - INTERVAL 60 SECOND)
         LIMIT 1`,
        [user.discordId]
      );
      if (recentRows.length > 0) {
        res.status(429).json({
          ok: false,
          error: 'Please wait 60 seconds before submitting another idea.',
        });
        return;
      }
    }

    const d = parsed.data;
    const authorName = user.globalName || user.username;

    const [insertRes] = await db.query<ResultSetHeader>(
      `INSERT INTO lumora_player_ideas
        (title, category, description, reason, preview_url, status, author_discord_id, author_name, author_avatar, author_role)
       VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?, ?)`,
      [
        d.title,
        d.category,
        d.description,
        d.reason,
        d.previewUrl,
        user.discordId,
        authorName,
        user.avatarUrl || null,
        user.staffRole,
      ]
    );

    const newId = insertRes.insertId;

    // Auto-upvote by author so every idea starts with 1 vote
    await db.query(
      'INSERT IGNORE INTO lumora_player_idea_votes (idea_id, discord_id) VALUES (?, ?)',
      [newId, user.discordId]
    );

    const all = await queryPlayerIdeas(user.discordId);
    const created = all.find((i) => i.id === newId) || null;
    res.status(201).json({ ok: true, idea: created });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.post('/:id/vote', requireAuthenticated, async (req: AuthedRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid idea ID.' });
      return;
    }

    const db = getDbPool();
    const [existsRows] = await db.query<RowDataPacket[]>(
      'SELECT id FROM lumora_player_ideas WHERE id = ? LIMIT 1',
      [id]
    );
    if (existsRows.length === 0) {
      res.status(404).json({ ok: false, error: 'Idea not found.' });
      return;
    }

    const discordId = req.user!.discordId;
    const [delRes] = await db.query<ResultSetHeader>(
      'DELETE FROM lumora_player_idea_votes WHERE idea_id = ? AND discord_id = ?',
      [id, discordId]
    );

    let voted = false;
    if (delRes.affectedRows === 0) {
      await db.query(
        'INSERT IGNORE INTO lumora_player_idea_votes (idea_id, discord_id) VALUES (?, ?)',
        [id, discordId]
      );
      voted = true;
    }

    const [countRows] = await db.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM lumora_player_idea_votes WHERE idea_id = ?',
      [id]
    );
    const voteCount = Number(countRows[0]?.cnt || 0);

    res.json({ ok: true, voted, voteCount });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.post('/:id/review', requireDevOrFounder, async (req: AuthedRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid idea ID.' });
      return;
    }

    const parsed = reviewIdeaSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'Invalid review payload.',
      });
      return;
    }

    const db = getDbPool();
    const [ideaRows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM lumora_player_ideas WHERE id = ? LIMIT 1',
      [id]
    );
    const ideaRow = ideaRows[0];
    if (!ideaRow) {
      res.status(404).json({ ok: false, error: 'Idea not found.' });
      return;
    }

    const d = parsed.data;
    const reviewer = req.user!.globalName || req.user!.username;
    let linkedTaskId: number | null = ideaRow.linked_task_id ? Number(ideaRow.linked_task_id) : null;

    if (d.action === 'promote') {
      if (!linkedTaskId) {
        const category = String(ideaRow.category) as PlayerIdeaCategory;
        const area = AREA_FROM_IDEA_CATEGORY[category] || 'General';
        const starterChecklist = [
          {
            id: `chk-${Date.now()}-1`,
            text: 'Design & scope implementation for player suggestion',
            done: false,
          },
          {
            id: `chk-${Date.now()}-2`,
            text: 'Test in-game and include in Patch Notes',
            done: false,
          },
        ];

        const [taskInsert] = await db.query<ResultSetHeader>(
          `INSERT INTO lumora_dev_tasks
            (title, task_type, area, status, priority, target_version, assignee_name,
             notes, reason, checklist_json, preview_url, created_by, updated_by)
           VALUES (?, 'feature', ?, ?, 'medium', ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(ideaRow.title),
            area,
            d.initialBoardStatus,
            d.targetVersion,
            reviewer,
            `Community Idea #${id} by ${String(ideaRow.author_name)}:\n\n${String(ideaRow.description)}`,
            String(ideaRow.reason),
            JSON.stringify(starterChecklist),
            ideaRow.preview_url ? String(ideaRow.preview_url) : null,
            reviewer,
            reviewer,
          ]
        );
        linkedTaskId = taskInsert.insertId;
      }

      const nextStatus: PlayerIdeaStatus =
        d.initialBoardStatus === 'in_progress' ? 'in_progress' : 'planned';

      await db.query(
        `UPDATE lumora_player_ideas
         SET status = ?, linked_task_id = ?, staff_response = ?, reviewed_by = ?, reviewed_at = NOW()
         WHERE id = ?`,
        [nextStatus, linkedTaskId, d.staffResponse || null, reviewer, id]
      );
    } else {
      const nextStatus = d.status || 'open';
      await db.query(
        `UPDATE lumora_player_ideas
         SET status = ?, staff_response = ?, reviewed_by = ?, reviewed_at = NOW()
         WHERE id = ?`,
        [nextStatus, d.staffResponse || null, reviewer, id]
      );
    }

    const all = await queryPlayerIdeas(req.user!.discordId);
    const updated = all.find((i) => i.id === id) || null;
    res.json({ ok: true, idea: updated, linkedTaskId });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.delete('/:id', requireAuthenticated, async (req: AuthedRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid idea ID.' });
      return;
    }

    const db = getDbPool();
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT id, author_discord_id, status, linked_task_id FROM lumora_player_ideas WHERE id = ? LIMIT 1',
      [id]
    );
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Idea not found.' });
      return;
    }

    const user = req.user!;
    const isStaffModerator = user.accessTier === 'superadmin' || user.accessTier === 'staff';
    const isAuthorEditable =
      String(existing.author_discord_id) === user.discordId &&
      String(existing.status) === 'open' &&
      !existing.linked_task_id;

    if (!isStaffModerator && !isAuthorEditable) {
      res.status(403).json({
        ok: false,
        error: 'Only staff moderators or the original author (while still under review) can remove this idea.',
      });
      return;
    }

    await db.query('DELETE FROM lumora_player_ideas WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

export default router;
