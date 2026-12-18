import crypto from 'crypto';
import type { RowDataPacket } from 'mysql2';
import { env, getAccessTier, type AccessTier, type StaffRole } from '../config/env.js';
import { getDbPool } from '../db/pool.js';

const DISCORD_API = 'https://discord.com/api/v10';
const SESSION_TTL_DAYS = 14;

export interface SessionUser {
  sessionId: number;
  discordId: string;
  username: string;
  globalName: string | null;
  avatarUrl: string | null;
  staffRole: StaffRole;
  accessTier: AccessTier;
}

const ROLE_PRIORITY: readonly StaffRole[] = [
  'founder',
  'developer',
  'head_admin',
  'admin',
  'helper',
  'donation_handler',
];

export function resolveStaffRoleFromRoleIds(roleIds: string[]): StaffRole | null {
  const roleSet = new Set(roleIds);
  for (const role of ROLE_PRIORITY) {
    if (role === 'member') continue;
    const configuredId = env.discord.roles[role];
    if (configuredId && roleSet.has(configuredId)) {
      return role;
    }
  }
  return null;
}

export function buildDiscordAuthorizeUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: env.discord.clientId,
    redirect_uri: env.discord.redirectUri,
    response_type: 'code',
    scope: 'identify',
    state,
    prompt: 'none',
  });
  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

export function buildAvatarUrl(discordId: string, avatarHash: string | null): string {
  if (!avatarHash) {
    const idx = Number(BigInt(discordId) >> 22n) % 6;
    return `https://cdn.discordapp.com/embed/avatars/${idx}.png`;
  }
  const ext = avatarHash.startsWith('a_') ? 'gif' : 'png';
  return `https://cdn.discordapp.com/avatars/${discordId}/${avatarHash}.${ext}?size=128`;
}

export async function exchangeDiscordCode(code: string): Promise<{
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
}> {
  const body = new URLSearchParams({
    client_id: env.discord.clientId,
    client_secret: env.discord.clientSecret,
    grant_type: 'authorization_code',
    code,
    redirect_uri: env.discord.redirectUri,
  });

  const tokenRes = await fetch(`${DISCORD_API}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Gagal menukar kode OAuth2 Discord (${tokenRes.status}): ${errText}`);
  }

  const tokenData = (await tokenRes.json()) as { access_token: string };
  const userRes = await fetch(`${DISCORD_API}/users/@me`, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  if (!userRes.ok) {
    throw new Error(`Gagal memuat profil Discord (${userRes.status})`);
  }

  return (await userRes.json()) as {
    id: string;
    username: string;
    global_name: string | null;
    avatar: string | null;
  };
}

export async function fetchGuildMember(discordId: string): Promise<{
  roles: string[];
  nick: string | null;
  user?: { id: string; username: string; global_name: string | null; avatar: string | null };
} | null> {
  if (!env.discord.guildId || !env.discord.botToken) {
    return null;
  }

  const res = await fetch(
    `${DISCORD_API}/guilds/${env.discord.guildId}/members/${encodeURIComponent(discordId)}`,
    {
      headers: {
        Authorization: `Bot ${env.discord.botToken}`,
      },
    }
  );

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Discord Guild API error (${res.status})`);
  }

  return (await res.json()) as {
    roles: string[];
    nick: string | null;
    user?: { id: string; username: string; global_name: string | null; avatar: string | null };
  };
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function createWebSession(params: {
  discordId: string;
  username: string;
  globalName: string | null;
  avatarUrl: string | null;
  staffRole: StaffRole;
  userAgent: string | null;
  ipAddress: string | null;
}): Promise<{ rawToken: string; user: SessionUser; expiresAt: Date }> {
  const accessTier = getAccessTier(params.staffRole);
  if (!accessTier) {
    throw new Error('Role staff tidak valid');
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  const db = getDbPool();
  const [result] = await db.query(
    `INSERT INTO lumora_web_sessions
      (token_hash, discord_id, username, global_name, avatar_url, staff_role, access_tier, user_agent, ip_address, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      tokenHash,
      params.discordId,
      params.username,
      params.globalName,
      params.avatarUrl,
      params.staffRole,
      accessTier,
      params.userAgent?.slice(0, 255) || null,
      params.ipAddress?.slice(0, 64) || null,
      expiresAt,
    ]
  );

  const insertId = Number((result as { insertId?: number }).insertId || 0);
  return {
    rawToken,
    expiresAt,
    user: {
      sessionId: insertId,
      discordId: params.discordId,
      username: params.username,
      globalName: params.globalName,
      avatarUrl: params.avatarUrl,
      staffRole: params.staffRole,
      accessTier,
    },
  };
}

export async function getSessionByToken(rawToken: string): Promise<SessionUser | null> {
  if (!rawToken) return null;
  const tokenHash = hashSessionToken(rawToken);
  const db = getDbPool();

  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT id, discord_id, username, global_name, avatar_url, staff_role, access_tier
     FROM lumora_web_sessions
     WHERE token_hash = ? AND expires_at > CURRENT_TIMESTAMP
     LIMIT 1`,
    [tokenHash]
  );

  const row = rows[0];
  if (!row) return null;

  return {
    sessionId: Number(row.id),
    discordId: String(row.discord_id),
    username: String(row.username),
    globalName: row.global_name ? String(row.global_name) : null,
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    staffRole: row.staff_role as StaffRole,
    accessTier: row.access_tier as AccessTier,
  };
}

export async function deleteSessionByToken(rawToken: string): Promise<void> {
  if (!rawToken) return;
  const db = getDbPool();
  await db.query('DELETE FROM lumora_web_sessions WHERE token_hash = ?', [hashSessionToken(rawToken)]);
}
