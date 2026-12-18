import 'dotenv/config';

export type StaffRole =
  | 'founder'
  | 'developer'
  | 'head_admin'
  | 'admin'
  | 'helper'
  | 'donation_handler'
  | 'member';
export type AccessTier = 'superadmin' | 'staff' | 'donation_handler' | 'player';

export const env = {
  port: Number(process.env.PORT || 8080),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  appUrl: process.env.APP_URL || 'http://localhost:5173',
  apiUrl: process.env.API_URL || 'http://localhost:8080',
  mysqlUrl: process.env.MYSQL_URL || '',
  discord: {
    clientId: process.env.DISCORD_CLIENT_ID || '',
    clientSecret: process.env.DISCORD_CLIENT_SECRET || '',
    redirectUri: process.env.DISCORD_REDIRECT_URI || 'http://localhost:8080/api/auth/discord/callback',
    guildId: process.env.DISCORD_GUILD_ID || '',
    botToken: process.env.DISCORD_BOT_TOKEN || '',
    roles: {
      founder: process.env.DISCORD_ROLE_FOUNDER || '1548997997768212560',
      developer: process.env.DISCORD_ROLE_DEVELOPER || '1553698826748043274',
      head_admin: process.env.DISCORD_ROLE_HEAD_ADMIN || '1551548329425510482',
      admin: process.env.DISCORD_ROLE_ADMIN || '1548998284876718140',
      helper: process.env.DISCORD_ROLE_HELPER || '1549113040035651604',
      donation_handler: process.env.DISCORD_ROLE_DONATION_HANDLER || '1583076654748532777',
    },
  },
  bridgeSecret: process.env.FIVEM_BRIDGE_SECRET || '',
  donationWebhookUrl: process.env.DONATION_WEBHOOK_URL || '',
  devAuthEnabled: process.env.NODE_ENV !== 'production' && process.env.DEV_AUTH_ENABLED !== 'false',
} as const;

export const SUPERADMIN_ROLES: readonly StaffRole[] = ['founder', 'developer', 'head_admin'];
export const STAFF_ROLES: readonly StaffRole[] = ['founder', 'developer', 'head_admin', 'admin', 'helper'];

export function getAccessTier(role: StaffRole | null): AccessTier | null {
  if (!role) return null;
  if (SUPERADMIN_ROLES.includes(role)) return 'superadmin';
  if (role === 'donation_handler') return 'donation_handler';
  if (role === 'member') return 'player';
  return 'staff';
}
