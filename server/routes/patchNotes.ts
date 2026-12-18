import { Router } from 'express';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { getDbPool } from '../db/pool.js';
import { env } from '../config/env.js';
import { requireSuperadmin, type AuthedRequest } from '../middleware/auth.js';
import {
  buildDiscordJumpUrl,
  deleteDiscordPatchNoteMessage,
  getPatchNotesDiscordSettings,
  listGuildDiscordMeta,
  mapPatchNoteRow,
  normalizeSections,
  publishPatchNoteToDiscord,
  savePatchNotesDiscordSettings,
  type DiscordSyncResult,
  type PatchNoteRecord,
} from '../services/discordPatchNotes.js';

const router = Router();
router.use(requireSuperadmin);

const sectionsSchema = z.object({
  added: z.array(z.string().trim().max(280)).default([]),
  improved: z.array(z.string().trim().max(280)).default([]),
  fixed: z.array(z.string().trim().max(280)).default([]),
  removed: z.array(z.string().trim().max(280)).default([]),
});

const patchNoteBodySchema = z.object({
  version: z.string().trim().min(1, 'Version label is required').max(32),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160),
  summary: z.string().trim().max(2500).optional().default(''),
  category: z.enum(['major', 'feature', 'fix', 'balance', 'maintenance']).default('feature'),
  bannerUrl: z.string().trim().max(512).nullable().optional(),
  sections: sectionsSchema,
  status: z.enum(['draft', 'published']).default('draft'),
  postToDiscord: z.boolean().optional(),
});

const discordSettingsSchema = z.object({
  channelId: z
    .string()
    .trim()
    .regex(/^\d{15,22}$/, 'Channel ID must be a valid Discord snowflake ID'),
  mentionMode: z.enum(['none', 'role', 'everyone']),
  mentionRoleId: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{15,22}$/.test(v), 'Role ID must be a valid Discord snowflake ID'),
  mentionRoleLabel: z.string().trim().max(80).default('Warga Lumora'),
  autoPostOnPublish: z.boolean(),
});

function slugify(version: string, title: string): string {
  const base = `${version}-${title}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
  return base || `release-${Date.now()}`;
}

async function generateUniqueSlug(version: string, title: string, excludeId?: number): Promise<string> {
  const db = getDbPool();
  const base = slugify(version, title);
  let candidate = base;
  let counter = 2;

  while (counter < 50) {
    const [rows] = await db.query<RowDataPacket[]>(
      excludeId
        ? 'SELECT id FROM lumora_patch_notes WHERE slug = ? AND id <> ? LIMIT 1'
        : 'SELECT id FROM lumora_patch_notes WHERE slug = ? LIMIT 1',
      excludeId ? [candidate, excludeId] : [candidate]
    );
    if (rows.length === 0) return candidate;
    candidate = `${base}-${counter}`;
    counter += 1;
  }

  return `${base}-${Date.now().toString(36)}`;
}

async function loadPatchNoteById(id: number): Promise<PatchNoteRecord | null> {
  const db = getDbPool();
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT * FROM lumora_patch_notes WHERE id = ? LIMIT 1',
    [id]
  );
  return rows[0] ? mapPatchNoteRow(rows[0]) : null;
}

function withJumpUrl(note: PatchNoteRecord) {
  return {
    ...note,
    discordJumpUrl:
      note.discordChannelId && note.discordMessageId
        ? buildDiscordJumpUrl(note.discordChannelId, note.discordMessageId)
        : null,
  };
}

router.get('/', async (_req, res) => {
  try {
    const db = getDbPool();
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM lumora_patch_notes
       ORDER BY
         CASE WHEN status = 'draft' THEN 0 ELSE 1 END ASC,
         COALESCE(published_at, created_at) DESC,
         id DESC`
    );
    const discordSettings = await getPatchNotesDiscordSettings();
    const notes = rows.map((row) => withJumpUrl(mapPatchNoteRow(row)));

    res.json({
      ok: true,
      notes,
      discordSettings,
      guildId: env.discord.guildId || null,
      botConfigured: Boolean(env.discord.botToken && env.discord.guildId),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.get('/discord-meta', async (_req, res) => {
  try {
    const meta = await listGuildDiscordMeta();
    res.json({
      ok: true,
      botConnected: meta.ok,
      channels: meta.channels,
      roles: meta.roles,
      warning: meta.error || null,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.put('/discord-settings', async (req: AuthedRequest, res) => {
  try {
    const parsed = discordSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'Invalid Discord delivery settings.',
      });
      return;
    }

    if (parsed.data.mentionMode === 'role' && !parsed.data.mentionRoleId) {
      res.status(400).json({
        ok: false,
        error: 'Role ID is required when Mention Mode is set to Role Ping.',
      });
      return;
    }

    const updatedBy = req.user!.globalName || req.user!.username;
    const saved = await savePatchNotesDiscordSettings(parsed.data, updatedBy);
    res.json({ ok: true, discordSettings: saved });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.post('/', async (req: AuthedRequest, res) => {
  try {
    const parsed = patchNoteBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'Invalid patch note data.',
      });
      return;
    }

    const data = parsed.data;
    const cleanSections = normalizeSections(data.sections);
    const totalEntries =
      cleanSections.added.length +
      cleanSections.improved.length +
      cleanSections.fixed.length +
      cleanSections.removed.length;

    if (totalEntries === 0 && !data.summary.trim()) {
      res.status(400).json({
        ok: false,
        error: 'Add a summary or at least one changelog entry before saving.',
      });
      return;
    }

    const db = getDbPool();
    const slug = await generateUniqueSlug(data.version, data.title);
    const authorName = req.user!.globalName || req.user!.username;
    const authorAvatar = req.user!.avatarUrl || null;
    const publishedAt = data.status === 'published' ? new Date() : null;

    const [insertRes] = await db.query<ResultSetHeader>(
      `INSERT INTO lumora_patch_notes
        (version, title, slug, summary, category, banner_url, sections_json, status, author_name, author_avatar, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.version,
        data.title,
        slug,
        data.summary,
        data.category,
        data.bannerUrl || null,
        JSON.stringify(cleanSections),
        data.status,
        authorName,
        authorAvatar,
        publishedAt,
      ]
    );

    let note = await loadPatchNoteById(insertRes.insertId);
    let discordSync: DiscordSyncResult | null = null;

    if (note && note.status === 'published') {
      const settings = await getPatchNotesDiscordSettings();
      const shouldPost = data.postToDiscord ?? settings.autoPostOnPublish;
      if (shouldPost) {
        discordSync = await publishPatchNoteToDiscord(note, settings);
        if (discordSync.ok && discordSync.channelId && discordSync.messageId) {
          await db.query(
            `UPDATE lumora_patch_notes
             SET discord_channel_id = ?, discord_message_id = ?, discord_synced_at = NOW()
             WHERE id = ?`,
            [discordSync.channelId, discordSync.messageId, note.id]
          );
          note = await loadPatchNoteById(note.id);
        }
      }
    }

    res.status(201).json({
      ok: true,
      note: note ? withJumpUrl(note) : null,
      discordSync,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.put('/:id', async (req: AuthedRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid patch note ID.' });
      return;
    }

    const existing = await loadPatchNoteById(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Patch note not found.' });
      return;
    }

    const parsed = patchNoteBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'Invalid patch note data.',
      });
      return;
    }

    const data = parsed.data;
    const cleanSections = normalizeSections(data.sections);
    const totalEntries =
      cleanSections.added.length +
      cleanSections.improved.length +
      cleanSections.fixed.length +
      cleanSections.removed.length;

    if (totalEntries === 0 && !data.summary.trim()) {
      res.status(400).json({
        ok: false,
        error: 'Add a summary or at least one changelog entry before saving.',
      });
      return;
    }

    const slug =
      existing.version !== data.version || existing.title !== data.title
        ? await generateUniqueSlug(data.version, data.title, id)
        : existing.slug;

    const publishedAt =
      data.status === 'published'
        ? existing.publishedAt
          ? new Date(existing.publishedAt)
          : new Date()
        : existing.publishedAt
          ? new Date(existing.publishedAt)
          : null;

    const db = getDbPool();
    await db.query(
      `UPDATE lumora_patch_notes
       SET version = ?, title = ?, slug = ?, summary = ?, category = ?, banner_url = ?,
           sections_json = ?, status = ?, published_at = ?
       WHERE id = ?`,
      [
        data.version,
        data.title,
        slug,
        data.summary,
        data.category,
        data.bannerUrl || null,
        JSON.stringify(cleanSections),
        data.status,
        publishedAt,
        id,
      ]
    );

    let updated = await loadPatchNoteById(id);
    let discordSync: DiscordSyncResult | null = null;

    if (updated && updated.status === 'published') {
      const settings = await getPatchNotesDiscordSettings();
      const justPublished = existing.status === 'draft' && updated.status === 'published';
      const shouldSync =
        data.postToDiscord === true ||
        (justPublished && data.postToDiscord !== false && settings.autoPostOnPublish);

      if (shouldSync) {
        discordSync = await publishPatchNoteToDiscord(updated, settings);
        if (discordSync.ok && discordSync.channelId && discordSync.messageId) {
          await db.query(
            `UPDATE lumora_patch_notes
             SET discord_channel_id = ?, discord_message_id = ?, discord_synced_at = NOW()
             WHERE id = ?`,
            [discordSync.channelId, discordSync.messageId, id]
          );
          updated = await loadPatchNoteById(id);
        }
      }
    }

    res.json({
      ok: true,
      note: updated ? withJumpUrl(updated) : null,
      discordSync,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.post('/:id/discord-sync', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid patch note ID.' });
      return;
    }

    const note = await loadPatchNoteById(id);
    if (!note) {
      res.status(404).json({ ok: false, error: 'Patch note not found.' });
      return;
    }

    if (note.status !== 'published') {
      res.status(400).json({
        ok: false,
        error: 'Only published patch notes can be posted to Discord. Change status to Published first.',
      });
      return;
    }

    const forceNew = Boolean(req.body?.forceNew);
    const settings = await getPatchNotesDiscordSettings();
    const sync = await publishPatchNoteToDiscord(note, settings, { forceNew });

    if (!sync.ok) {
      res.status(502).json({ ok: false, error: sync.error || 'Discord sync failed.' });
      return;
    }

    const db = getDbPool();
    await db.query(
      `UPDATE lumora_patch_notes
       SET discord_channel_id = ?, discord_message_id = ?, discord_synced_at = NOW()
       WHERE id = ?`,
      [sync.channelId || null, sync.messageId || null, id]
    );

    const refreshed = await loadPatchNoteById(id);
    res.json({
      ok: true,
      note: refreshed ? withJumpUrl(refreshed) : null,
      discordSync: sync,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid patch note ID.' });
      return;
    }

    const existing = await loadPatchNoteById(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Patch note not found.' });
      return;
    }

    const deleteDiscord = req.query.deleteDiscord === 'true';
    let discordWarning: string | null = null;
    if (deleteDiscord && existing.discordChannelId && existing.discordMessageId) {
      const delRes = await deleteDiscordPatchNoteMessage(
        existing.discordChannelId,
        existing.discordMessageId
      );
      if (!delRes.ok) {
        discordWarning = delRes.error || null;
      }
    }

    const db = getDbPool();
    await db.query('DELETE FROM lumora_patch_notes WHERE id = ?', [id]);
    res.json({ ok: true, discordWarning });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

export default router;
