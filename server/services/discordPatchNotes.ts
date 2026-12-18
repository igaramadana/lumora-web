import type { RowDataPacket } from 'mysql2';
import { env } from '../config/env.js';
import { getDbPool } from '../db/pool.js';
import {
  DEFAULT_PATCH_NOTES_DISCORD,
  type PatchNotesDiscordSettings,
} from '../db/migrate.js';

export type PatchNoteCategory = 'major' | 'feature' | 'fix' | 'balance' | 'maintenance';
export type PatchNoteStatus = 'draft' | 'published';

export interface PatchNoteSections {
  added: string[];
  improved: string[];
  fixed: string[];
  removed: string[];
}

export interface PatchNoteRecord {
  id: number;
  version: string;
  title: string;
  slug: string;
  summary: string;
  category: PatchNoteCategory;
  bannerUrl: string | null;
  sections: PatchNoteSections;
  status: PatchNoteStatus;
  authorName: string;
  authorAvatar: string | null;
  discordChannelId: string | null;
  discordMessageId: string | null;
  discordSyncedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DiscordChannelOption {
  id: string;
  name: string;
  type: 'text' | 'announcement';
  categoryName: string | null;
  position: number;
}

export interface DiscordRoleOption {
  id: string;
  name: string;
  colorHex: string | null;
  position: number;
}

export interface DiscordSyncResult {
  ok: boolean;
  action?: 'created' | 'updated';
  channelId?: string;
  messageId?: string;
  jumpUrl?: string;
  error?: string;
}

const DISCORD_API_BASE = 'https://discord.com/api/v10';

const CATEGORY_EMBED_META: Record<PatchNoteCategory, { label: string; color: number }> = {
  major: { label: 'Major Update', color: 0x8b5cf6 },
  feature: { label: 'New Feature', color: 0x7c3aed },
  fix: { label: 'Bug Fix', color: 0x10b981 },
  balance: { label: 'Economy & Balance', color: 0xf59e0b },
  maintenance: { label: 'Maintenance', color: 0x38bdf8 },
};

export function normalizeSections(raw: unknown): PatchNoteSections {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const cleanList = (val: unknown): string[] => {
    if (!Array.isArray(val)) return [];
    return val
      .map((item) => String(item ?? '').trim())
      .filter((item) => item.length > 0)
      .slice(0, 60);
  };
  return {
    added: cleanList(obj.added),
    improved: cleanList(obj.improved),
    fixed: cleanList(obj.fixed),
    removed: cleanList(obj.removed),
  };
}

export function mapPatchNoteRow(row: RowDataPacket): PatchNoteRecord {
  let parsedSections: PatchNoteSections = { added: [], improved: [], fixed: [], removed: [] };
  if (row.sections_json) {
    try {
      parsedSections = normalizeSections(JSON.parse(String(row.sections_json)));
    } catch {
      parsedSections = { added: [], improved: [], fixed: [], removed: [] };
    }
  }

  return {
    id: Number(row.id),
    version: String(row.version),
    title: String(row.title),
    slug: String(row.slug),
    summary: row.summary ? String(row.summary) : '',
    category: String(row.category) as PatchNoteCategory,
    bannerUrl: row.banner_url ? String(row.banner_url) : null,
    sections: parsedSections,
    status: String(row.status) as PatchNoteStatus,
    authorName: String(row.author_name),
    authorAvatar: row.author_avatar ? String(row.author_avatar) : null,
    discordChannelId: row.discord_channel_id ? String(row.discord_channel_id) : null,
    discordMessageId: row.discord_message_id ? String(row.discord_message_id) : null,
    discordSyncedAt: row.discord_synced_at ? new Date(row.discord_synced_at).toISOString() : null,
    publishedAt: row.published_at ? new Date(row.published_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function getPatchNotesDiscordSettings(): Promise<PatchNotesDiscordSettings> {
  const db = getDbPool();
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT value_json FROM lumora_cms_settings WHERE setting_key = ? LIMIT 1',
    ['patch_notes_discord']
  );
  if (!rows[0]?.value_json) return DEFAULT_PATCH_NOTES_DISCORD;
  try {
    return {
      ...DEFAULT_PATCH_NOTES_DISCORD,
      ...(JSON.parse(String(rows[0].value_json)) as Partial<PatchNotesDiscordSettings>),
    };
  } catch {
    return DEFAULT_PATCH_NOTES_DISCORD;
  }
}

export async function savePatchNotesDiscordSettings(
  settings: PatchNotesDiscordSettings,
  updatedBy: string
): Promise<PatchNotesDiscordSettings> {
  const db = getDbPool();
  await db.query(
    `INSERT INTO lumora_cms_settings (setting_key, value_json, updated_by)
     VALUES ('patch_notes_discord', ?, ?)
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_by = VALUES(updated_by)`,
    [JSON.stringify(settings), updatedBy]
  );
  return settings;
}

export async function listGuildDiscordMeta(): Promise<{
  ok: boolean;
  channels: DiscordChannelOption[];
  roles: DiscordRoleOption[];
  error?: string;
}> {
  if (!env.discord.botToken || !env.discord.guildId) {
    return {
      ok: false,
      channels: [],
      roles: [],
      error: 'DISCORD_BOT_TOKEN or DISCORD_GUILD_ID is not configured on the server.',
    };
  }

  const headers = {
    Authorization: `Bot ${env.discord.botToken}`,
  };

  try {
    const [channelsRes, rolesRes] = await Promise.all([
      fetch(`${DISCORD_API_BASE}/guilds/${env.discord.guildId}/channels`, { headers }),
      fetch(`${DISCORD_API_BASE}/guilds/${env.discord.guildId}/roles`, { headers }),
    ]);

    if (!channelsRes.ok) {
      const detail = await readDiscordError(channelsRes);
      return {
        ok: false,
        channels: [],
        roles: [],
        error: `Discord channels lookup failed (${channelsRes.status}): ${detail}`,
      };
    }

    const rawChannels = (await channelsRes.json()) as Array<{
      id: string;
      name: string;
      type: number;
      parent_id?: string | null;
      position?: number;
    }>;

    const categories = new Map<string, { name: string; position: number }>();
    for (const ch of rawChannels) {
      if (ch.type === 4) {
        categories.set(ch.id, { name: ch.name, position: ch.position ?? 0 });
      }
    }

    const channels: DiscordChannelOption[] = rawChannels
      .filter((ch) => ch.type === 0 || ch.type === 5)
      .map((ch) => ({
        id: ch.id,
        name: ch.name,
        type: (ch.type === 5 ? 'announcement' : 'text') as 'text' | 'announcement',
        categoryName: ch.parent_id ? (categories.get(ch.parent_id)?.name ?? null) : null,
        position: ch.position ?? 0,
      }))
      .sort((a, b) => {
        const catA = a.categoryName || '';
        const catB = b.categoryName || '';
        if (catA !== catB) return catA.localeCompare(catB);
        return a.position - b.position;
      });

    let roles: DiscordRoleOption[] = [];
    if (rolesRes.ok) {
      const rawRoles = (await rolesRes.json()) as Array<{
        id: string;
        name: string;
        color: number;
        position: number;
        managed?: boolean;
      }>;
      roles = rawRoles
        .filter((r) => r.name !== '@everyone' && !r.managed)
        .map((r) => ({
          id: r.id,
          name: r.name,
          colorHex: r.color ? `#${r.color.toString(16).padStart(6, '0')}` : null,
          position: r.position ?? 0,
        }))
        .sort((a, b) => b.position - a.position);
    }

    return { ok: true, channels, roles };
  } catch (err) {
    return {
      ok: false,
      channels: [],
      roles: [],
      error: (err as Error).message || 'Failed to contact Discord API.',
    };
  }
}

function buildSectionFieldValue(items: string[], maxLen = 1000): string {
  const lines: string[] = [];
  let totalLen = 0;

  for (let i = 0; i < items.length; i += 1) {
    const bullet = `• ${items[i]}`;
    const remaining = items.length - i;
    const overflowNotice = remaining > 0 ? `\n*...and ${remaining} more on the website*` : '';
    if (totalLen + bullet.length + 1 + overflowNotice.length > maxLen) {
      lines.push(`*...and ${remaining} more on the website*`);
      break;
    }
    lines.push(bullet);
    totalLen += bullet.length + 1;
  }

  return lines.join('\n').slice(0, 1024);
}

function resolvePublicMediaUrl(url: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const base = env.appUrl.replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(base)) return null;
  if (trimmed.startsWith('/')) return `${base}${trimmed}`;
  return `${base}/${trimmed}`;
}

function isDiscordAccessibleUrl(url: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return host !== 'localhost' && host !== '127.0.0.1';
  } catch {
    return false;
  }
}

function buildDiscordPayload(
  note: PatchNoteRecord,
  settings: PatchNotesDiscordSettings
) {
  const categoryMeta = CATEGORY_EMBED_META[note.category] || CATEGORY_EMBED_META.feature;
  const baseAppUrl = env.appUrl.replace(/\/+$/, '');
  const releaseUrl = `${baseAppUrl}/patch-notes?release=${encodeURIComponent(note.slug)}`;
  const canLinkUrl = isDiscordAccessibleUrl(releaseUrl);

  const fields: Array<{ name: string; value: string; inline: boolean }> = [];
  if (note.sections.added.length > 0) {
    fields.push({
      name: `+ Added (${note.sections.added.length})`,
      value: buildSectionFieldValue(note.sections.added),
      inline: false,
    });
  }
  if (note.sections.improved.length > 0) {
    fields.push({
      name: `~ Improved & Changed (${note.sections.improved.length})`,
      value: buildSectionFieldValue(note.sections.improved),
      inline: false,
    });
  }
  if (note.sections.fixed.length > 0) {
    fields.push({
      name: `✓ Bug Fixes (${note.sections.fixed.length})`,
      value: buildSectionFieldValue(note.sections.fixed),
      inline: false,
    });
  }
  if (note.sections.removed.length > 0) {
    fields.push({
      name: `- Removed (${note.sections.removed.length})`,
      value: buildSectionFieldValue(note.sections.removed),
      inline: false,
    });
  }

  const embed: Record<string, unknown> = {
    author: {
      name: `Lumora Roleplay · ${categoryMeta.label}`,
    },
    title: `[${note.version}] ${note.title}`.slice(0, 256),
    color: categoryMeta.color,
    description: note.summary ? note.summary.slice(0, 4000) : undefined,
    fields,
    footer: {
      text: `Published by ${note.authorName} · Lumora Roleplay`,
    },
    timestamp: note.publishedAt || note.updatedAt || new Date().toISOString(),
  };

  if (canLinkUrl) {
    embed.url = releaseUrl;
  }

  const resolvedBanner = resolvePublicMediaUrl(note.bannerUrl);
  if (resolvedBanner && isDiscordAccessibleUrl(resolvedBanner)) {
    embed.image = { url: resolvedBanner };
  }

  let content = '';
  let allowedMentions: Record<string, unknown> = { parse: [] };

  if (settings.mentionMode === 'everyone') {
    content = '@everyone';
    allowedMentions = { parse: ['everyone'] };
  } else if (settings.mentionMode === 'role' && settings.mentionRoleId.trim()) {
    const cleanRoleId = settings.mentionRoleId.trim();
    content = `<@&${cleanRoleId}>`;
    allowedMentions = { roles: [cleanRoleId] };
  }

  const payload: Record<string, unknown> = {
    content,
    embeds: [embed],
    allowed_mentions: allowedMentions,
  };

  if (canLinkUrl) {
    payload.components = [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 5,
            label: 'Read Full Patch Notes',
            url: releaseUrl,
          },
        ],
      },
    ];
  }

  return payload;
}

async function readDiscordError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string; code?: number };
    if (body.message) {
      return body.code ? `${body.message} (code ${body.code})` : body.message;
    }
  } catch {
    // ignore JSON parse errors
  }
  return res.statusText || 'Unknown Discord API error';
}

export async function publishPatchNoteToDiscord(
  note: PatchNoteRecord,
  settings: PatchNotesDiscordSettings,
  options: { forceNew?: boolean } = {}
): Promise<DiscordSyncResult> {
  if (!env.discord.botToken) {
    return { ok: false, error: 'DISCORD_BOT_TOKEN is not configured on the server.' };
  }

  const targetChannelId = settings.channelId.trim();
  if (!targetChannelId) {
    return { ok: false, error: 'No Discord target channel ID configured.' };
  }

  const payload = buildDiscordPayload(note, settings);
  const headers = {
    Authorization: `Bot ${env.discord.botToken}`,
    'Content-Type': 'application/json',
  };

  const canUpdateExisting =
    !options.forceNew &&
    Boolean(note.discordMessageId) &&
    note.discordChannelId === targetChannelId;

  try {
    if (canUpdateExisting && note.discordMessageId) {
      const patchRes = await fetch(
        `${DISCORD_API_BASE}/channels/${targetChannelId}/messages/${note.discordMessageId}`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify(payload),
        }
      );

      if (patchRes.ok) {
        const updated = (await patchRes.json()) as { id: string; channel_id: string };
        return {
          ok: true,
          action: 'updated',
          channelId: updated.channel_id || targetChannelId,
          messageId: updated.id,
          jumpUrl: buildDiscordJumpUrl(updated.channel_id || targetChannelId, updated.id),
        };
      }

      // If message was deleted in Discord (404), fall through to create a fresh post
      if (patchRes.status !== 404) {
        const detail = await readDiscordError(patchRes);
        return {
          ok: false,
          error: `Discord update failed (${patchRes.status}): ${detail}`,
        };
      }
    }

    const postRes = await fetch(`${DISCORD_API_BASE}/channels/${targetChannelId}/messages`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    if (!postRes.ok) {
      const detail = await readDiscordError(postRes);
      return {
        ok: false,
        error: `Discord post failed (${postRes.status}): ${detail}`,
      };
    }

    const created = (await postRes.json()) as { id: string; channel_id: string };
    return {
      ok: true,
      action: 'created',
      channelId: created.channel_id || targetChannelId,
      messageId: created.id,
      jumpUrl: buildDiscordJumpUrl(created.channel_id || targetChannelId, created.id),
    };
  } catch (err) {
    return {
      ok: false,
      error: (err as Error).message || 'Failed to deliver patch note to Discord.',
    };
  }
}

export async function deleteDiscordPatchNoteMessage(
  channelId: string,
  messageId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!env.discord.botToken || !channelId || !messageId) {
    return { ok: true };
  }

  try {
    const res = await fetch(
      `${DISCORD_API_BASE}/channels/${channelId}/messages/${messageId}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bot ${env.discord.botToken}`,
        },
      }
    );
    if (res.ok || res.status === 404) {
      return { ok: true };
    }
    const detail = await readDiscordError(res);
    return { ok: false, error: `Discord delete failed (${res.status}): ${detail}` };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export function buildDiscordJumpUrl(channelId: string, messageId: string): string {
  const guildId = env.discord.guildId || '@me';
  return `https://discord.com/channels/${guildId}/${channelId}/${messageId}`;
}
