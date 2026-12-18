import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2';
import { env, type StaffRole } from '../config/env.js';
import { getDbPool } from '../db/pool.js';
import {
  buildAvatarUrl,
  buildDiscordAuthorizeUrl,
  createWebSession,
  deleteSessionByToken,
  exchangeDiscordCode,
  fetchGuildMember,
  resolveStaffRoleFromRoleIds,
} from '../services/discordAuth.js';
import { requireAuthenticated, type AuthedRequest } from '../middleware/auth.js';

const router = Router();
const COOKIE_NAME = 'lumora_session';
const OAUTH_STATE_COOKIE = 'lumora_oauth_state';
const OAUTH_NEXT_COOKIE = 'lumora_oauth_next';

function sanitizeNextPath(raw: unknown): string | null {
  const str = String(raw || '').trim();
  if (!str.startsWith('/') || str.startsWith('//')) return null;
  return str.slice(0, 200);
}

function cookieOptions(maxAgeMs: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.isProd,
    path: '/',
    maxAge: maxAgeMs,
  };
}

router.get('/config', (_req, res) => {
  res.json({
    ok: true,
    discordOAuthConfigured: Boolean(env.discord.clientId && env.discord.clientSecret),
    devAuthEnabled: env.devAuthEnabled,
    guildId: env.discord.guildId,
  });
});

router.get('/discord', (req, res) => {
  if (!env.discord.clientId || !env.discord.clientSecret) {
    res.redirect(`${env.appUrl}/login?error=oauth_not_configured`);
    return;
  }
  const state = crypto.randomBytes(24).toString('hex');
  res.cookie(OAUTH_STATE_COOKIE, state, cookieOptions(10 * 60 * 1000));
  const nextPath = sanitizeNextPath(req.query.next);
  if (nextPath) {
    res.cookie(OAUTH_NEXT_COOKIE, nextPath, cookieOptions(10 * 60 * 1000));
  } else {
    res.clearCookie(OAUTH_NEXT_COOKIE, { path: '/' });
  }
  res.redirect(buildDiscordAuthorizeUrl(state));
});

router.get('/discord/callback', async (req, res) => {
  try {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const savedState = String(req.cookies?.[OAUTH_STATE_COOKIE] || '');
    const nextPath = sanitizeNextPath(req.cookies?.[OAUTH_NEXT_COOKIE]);
    res.clearCookie(OAUTH_STATE_COOKIE, { path: '/' });
    res.clearCookie(OAUTH_NEXT_COOKIE, { path: '/' });

    if (!code || !state || !savedState || state !== savedState) {
      res.redirect(`${env.appUrl}/login?error=invalid_state`);
      return;
    }

    const discordUser = await exchangeDiscordCode(code);
    const member = await fetchGuildMember(discordUser.id);

    if (!member) {
      res.redirect(`${env.appUrl}/login?error=not_in_guild`);
      return;
    }

    const staffRole: StaffRole = resolveStaffRoleFromRoleIds(member.roles) || 'member';

    const { rawToken } = await createWebSession({
      discordId: discordUser.id,
      username: discordUser.username,
      globalName: member.nick || discordUser.global_name || discordUser.username,
      avatarUrl: buildAvatarUrl(discordUser.id, discordUser.avatar),
      staffRole,
      userAgent: req.get('user-agent') || null,
      ipAddress: req.ip || null,
    });

    res.cookie(COOKIE_NAME, rawToken, cookieOptions(14 * 24 * 60 * 60 * 1000));
    const defaultPath =
      staffRole === 'member'
        ? '/ideas'
        : staffRole === 'donation_handler'
          ? '/panel/admin/donation'
          : '/panel/reports';
    const targetPath =
      nextPath && !(staffRole === 'member' && nextPath.startsWith('/panel'))
        ? nextPath
        : defaultPath;
    res.redirect(`${env.appUrl}${targetPath}`);
  } catch (err) {
    console.error('[auth/discord/callback]', err);
    res.redirect(`${env.appUrl}/login?error=oauth_failed`);
  }
});

// Local Dev Login: verifies a real Discord ID against the Lumora Discord Guild Bot API,
// OR allows role preview in non-production environments when OAuth2 secret is not yet pasted.
const devLoginSchema = z.object({
  discordId: z.string().regex(/^\d{17,22}$/, 'Discord ID must be 17 to 22 digits').optional(),
  previewRole: z
    .enum(['founder', 'developer', 'head_admin', 'admin', 'helper', 'donation_handler', 'member'])
    .optional(),
  displayName: z.string().min(2).max(60).optional(),
});

router.post('/dev-login', async (req, res) => {
  if (!env.devAuthEnabled) {
    res.status(403).json({ ok: false, error: 'Dev login is disabled in production mode.' });
    return;
  }

  const parsed = devLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid input.' });
    return;
  }

  try {
    const { discordId, previewRole, displayName } = parsed.data;

    if (discordId) {
      const member = await fetchGuildMember(discordId);
      if (!member) {
        res.status(404).json({ ok: false, error: 'Discord ID was not found in the Lumora Discord guild.' });
        return;
      }
      const staffRole: StaffRole = resolveStaffRoleFromRoleIds(member.roles) || 'member';

      const username = member.user?.username || displayName || `staff_${discordId.slice(-4)}`;
      const globalName = member.nick || member.user?.global_name || username;
      const avatarUrl = buildAvatarUrl(discordId, member.user?.avatar || null);

      const { rawToken, user } = await createWebSession({
        discordId,
        username,
        globalName,
        avatarUrl,
        staffRole,
        userAgent: req.get('user-agent') || null,
        ipAddress: req.ip || null,
      });

      res.cookie(COOKIE_NAME, rawToken, cookieOptions(14 * 24 * 60 * 60 * 1000));
      res.json({ ok: true, user });
      return;
    }

    if (!previewRole) {
      res.status(400).json({ ok: false, error: 'Enter a Discord ID or choose a local preview role.' });
      return;
    }

    const roleMap: Record<StaffRole, { id: string; name: string }> = {
      founder: { id: '900000000000000001', name: displayName || 'Founder Lumora (Dev)' },
      developer: { id: '900000000000000002', name: displayName || 'Developer Lumora (Dev)' },
      head_admin: { id: '900000000000000003', name: displayName || 'Head Admin (Dev)' },
      admin: { id: '900000000000000004', name: displayName || 'Admin Lumora (Dev)' },
      helper: { id: '900000000000000005', name: displayName || 'Helper Lumora (Dev)' },
      donation_handler: { id: '900000000000000006', name: displayName || 'Donation Handler (Dev)' },
      member: { id: '900000000000000007', name: displayName || 'Lumora Citizen (Dev)' },
    };

    const selected = roleMap[previewRole];
    const { rawToken, user } = await createWebSession({
      discordId: selected.id,
      username: previewRole,
      globalName: selected.name,
      avatarUrl: buildAvatarUrl(selected.id, null),
      staffRole: previewRole,
      userAgent: req.get('user-agent') || null,
      ipAddress: req.ip || null,
    });

    res.cookie(COOKIE_NAME, rawToken, cookieOptions(14 * 24 * 60 * 60 * 1000));
    res.json({ ok: true, user });
  } catch (err) {
    res.status(500).json({ ok: false, error: (err as Error).message });
  }
});

router.get('/me', (req: AuthedRequest, res) => {
  res.json({ ok: true, user: req.user || null });
});

router.post('/logout', async (req: AuthedRequest, res) => {
  if (req.sessionToken) {
    await deleteSessionByToken(req.sessionToken);
  }
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

// Multi-device session management: list & revoke active sessions for current user
router.get('/sessions', requireAuthenticated, async (req: AuthedRequest, res) => {
  const db = getDbPool();
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT id, user_agent, ip_address, created_at, last_seen_at, expires_at
     FROM lumora_web_sessions
     WHERE discord_id = ? AND expires_at > CURRENT_TIMESTAMP
     ORDER BY last_seen_at DESC`,
    [req.user!.discordId]
  );

  res.json({
    ok: true,
    sessions: rows.map((r) => ({
      id: Number(r.id),
      isCurrent: Number(r.id) === req.user!.sessionId,
      userAgent: r.user_agent ? String(r.user_agent) : 'Browser',
      ipAddress: r.ip_address ? String(r.ip_address) : '-',
      createdAt: new Date(r.created_at).toISOString(),
      lastSeenAt: new Date(r.last_seen_at).toISOString(),
      expiresAt: new Date(r.expires_at).toISOString(),
    })),
  });
});

router.delete('/sessions/:id', requireAuthenticated, async (req: AuthedRequest, res) => {
  const sessionId = Number(req.params.id);
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    res.status(400).json({ ok: false, error: 'Invalid session ID.' });
    return;
  }

  const db = getDbPool();
  await db.query('DELETE FROM lumora_web_sessions WHERE id = ? AND discord_id = ?', [
    sessionId,
    req.user!.discordId,
  ]);
  res.json({ ok: true });
});

export default router;
