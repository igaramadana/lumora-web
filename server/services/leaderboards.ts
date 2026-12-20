import type { RowDataPacket } from 'mysql2';
import { getDbPool } from '../db/pool.js';
import { buildStaffKpiAnalytics } from './staffKpi.js';

export interface PvpLeaderboardEntry {
  rank: number;
  name: string;
  gang: string | null;
  rating: number;
  wins: number;
  losses: number;
  kills: number;
  deaths: number;
  headshots: number;
  kdRatio: number;
  winRate: number;
  bestStreak: number;
}

export interface FishingLeaderboardEntry {
  rank: number;
  playerName: string;
  level: number;
  xp: number;
  totalCatches: number;
  totalWeightKg: number;
  speciesCaught: number;
  recordsHeld: number;
}

export interface FishingRecordEntry {
  fishKey: string;
  fishName: string;
  playerName: string;
  weightKg: number;
  zone: string;
  caughtAt: string;
}

export interface PublicLeaderboardsPayload {
  pvp: PvpLeaderboardEntry[];
  fishing: FishingLeaderboardEntry[];
  fishingRecords: FishingRecordEntry[];
  totals: {
    pvpPlayers: number;
    fishingPlayers: number;
    speciesRecords: number;
  };
  updatedAt: string;
}

const cachedPublicLeaderboards = new Map<
  number,
  { data: PublicLeaderboardsPayload; expiresAt: number }
>();
const CACHE_TTL_MS = 30_000;

function formatSnakeLabel(raw: string): string {
  return raw
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export async function getPublicLeaderboards(limit = 25): Promise<PublicLeaderboardsPayload> {
  const safeLimit = Math.min(50, Math.max(3, Math.floor(limit || 25)));
  const cached = cachedPublicLeaderboards.get(safeLimit);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const db = getDbPool();

  // 1. PvP Arena Rankings (character name + combat metrics only; no citizenid exposed)
  const [pvpRows] = await db.query<RowDataPacket[]>(
    `SELECT name, gang, rating, wins, losses, kills, deaths, headshots, best_streak
     FROM lumora_pvp_stats
     WHERE name IS NOT NULL AND TRIM(name) <> ''
       AND (rating > 0 OR kills > 0 OR wins > 0)
     ORDER BY rating DESC, kills DESC, wins DESC
     LIMIT ?`,
    [safeLimit]
  );

  // Fallback if all players currently have 0 rating/kills so board still renders active profiles
  let effectivePvpRows = pvpRows;
  if (effectivePvpRows.length === 0) {
    const [fallbackRows] = await db.query<RowDataPacket[]>(
      `SELECT name, gang, rating, wins, losses, kills, deaths, headshots, best_streak
       FROM lumora_pvp_stats
       WHERE name IS NOT NULL AND TRIM(name) <> ''
       ORDER BY updated_at DESC
       LIMIT ?`,
      [safeLimit]
    );
    effectivePvpRows = fallbackRows;
  }

  const pvp: PvpLeaderboardEntry[] = effectivePvpRows.map((r, idx) => {
    const kills = Number(r.kills || 0);
    const deaths = Number(r.deaths || 0);
    const wins = Number(r.wins || 0);
    const losses = Number(r.losses || 0);
    const matches = wins + losses;
    const kdRatio = deaths > 0 ? Number((kills / deaths).toFixed(2)) : kills;
    const winRate = matches > 0 ? Math.round((wins / matches) * 100) : 0;

    return {
      rank: idx + 1,
      name: String(r.name),
      gang: r.gang && String(r.gang).trim() ? String(r.gang).trim() : null,
      rating: Number(r.rating || 0),
      wins,
      losses,
      kills,
      deaths,
      headshots: Number(r.headshots || 0),
      kdRatio,
      winRate,
      bestStreak: Number(r.best_streak || 0),
    };
  });

  // 2. Fishing Masters (level, xp, catches, weight, Fishdex species, trophy records — no money/citizenid)
  const [fishingRows] = await db.query<RowDataPacket[]>(
    `SELECT
       fp.player_name,
       fp.level,
       fp.xp,
       fp.total_catches,
       fp.total_weight_g,
       COALESCE(fd.species_count, 0) AS species_caught,
       COALESCE(fr.records_count, 0) AS records_held
     FROM gatrons_fishing_players fp
     LEFT JOIN (
       SELECT citizenid, COUNT(DISTINCT fish_key) AS species_count
       FROM gatrons_fishing_fishdex
       GROUP BY citizenid
     ) fd ON fd.citizenid = fp.citizenid
     LEFT JOIN (
       SELECT citizenid, COUNT(*) AS records_count
       FROM gatrons_fishing_records
       GROUP BY citizenid
     ) fr ON fr.citizenid = fp.citizenid
     WHERE fp.player_name IS NOT NULL AND TRIM(fp.player_name) <> ''
     ORDER BY fp.level DESC, fp.xp DESC, fp.total_catches DESC
     LIMIT ?`,
    [safeLimit]
  );

  const fishing: FishingLeaderboardEntry[] = fishingRows.map((r, idx) => ({
    rank: idx + 1,
    playerName: String(r.player_name),
    level: Number(r.level || 1),
    xp: Number(r.xp || 0),
    totalCatches: Number(r.total_catches || 0),
    totalWeightKg: Number((Number(r.total_weight_g || 0) / 1000).toFixed(1)),
    speciesCaught: Number(r.species_caught || 0),
    recordsHeld: Number(r.records_held || 0),
  }));

  // 3. Top 4 heaviest single fish records
  const [recordRows] = await db.query<RowDataPacket[]>(
    `SELECT fish_key, player_name, weight_g, zone, caught_at
     FROM gatrons_fishing_records
     WHERE player_name IS NOT NULL AND TRIM(player_name) <> ''
     ORDER BY weight_g DESC
     LIMIT 4`
  );

  const fishingRecords: FishingRecordEntry[] = recordRows.map((r) => ({
    fishKey: String(r.fish_key),
    fishName: formatSnakeLabel(String(r.fish_key)),
    playerName: String(r.player_name),
    weightKg: Number((Number(r.weight_g || 0) / 1000).toFixed(2)),
    zone: formatSnakeLabel(String(r.zone || 'coastal')),
    caughtAt: r.caught_at ? new Date(r.caught_at).toISOString() : new Date().toISOString(),
  }));

  // 4. Totals
  const [[pvpCountRow]] = await db.query<RowDataPacket[]>(
    'SELECT COUNT(*) AS cnt FROM lumora_pvp_stats'
  );
  const [[fishCountRow]] = await db.query<RowDataPacket[]>(
    'SELECT COUNT(*) AS cnt FROM gatrons_fishing_players'
  );
  const [[recCountRow]] = await db.query<RowDataPacket[]>(
    'SELECT COUNT(*) AS cnt FROM gatrons_fishing_records'
  );

  const payload: PublicLeaderboardsPayload = {
    pvp,
    fishing,
    fishingRecords,
    totals: {
      pvpPlayers: Number(pvpCountRow?.cnt || 0),
      fishingPlayers: Number(fishCountRow?.cnt || 0),
      speciesRecords: Number(recCountRow?.cnt || 0),
    },
    updatedAt: new Date().toISOString(),
  };

  cachedPublicLeaderboards.set(safeLimit, {
    data: payload,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return payload;
}

export async function getStaffLeaderboard(days: number, sortBy: 'kpi' | 'hours' | 'reports') {
  const safeDays = days === 0 ? 365 : Math.min(365, Math.max(1, Math.floor(days || 30)));
  const analytics = await buildStaffKpiAnalytics({ days: safeDays, includeRecentShifts: false });

  const entries = [...analytics.staff].map((s) => ({
    discordId: s.discordId,
    staffName: s.staffName,
    staffRole: s.staffRole,
    isOnShift: s.isOnShift,
    totalShiftHours: s.totalShiftHours,
    shiftCount: s.shiftCount,
    activeDays: s.activeDays,
    reportsClaimed: s.reportsClaimed,
    reportsResolved: s.reportsResolved,
    avgResolveMinutes: s.avgResolveMinutes,
    webRepliesCount: s.webRepliesCount,
    kpiScore: s.kpiScore,
    payrollTier: s.payrollTier,
  }));

  entries.sort((a, b) => {
    if (sortBy === 'hours') {
      return b.totalShiftHours - a.totalShiftHours || b.kpiScore - a.kpiScore;
    }
    if (sortBy === 'reports') {
      return (
        b.reportsResolved - a.reportsResolved ||
        b.webRepliesCount - a.webRepliesCount ||
        b.kpiScore - a.kpiScore
      );
    }
    return b.kpiScore - a.kpiScore || b.totalShiftHours - a.totalShiftHours;
  });

  return {
    periodDays: days === 0 ? 0 : safeDays,
    sortBy,
    summary: {
      onShiftCount: analytics.summary.onShiftCount,
      totalTrackedStaff: analytics.summary.totalTrackedStaff,
      totalShiftHours: analytics.summary.totalShiftHours,
      totalReportsResolved: analytics.summary.totalReportsResolved,
      avgKpiScore: analytics.summary.avgKpiScore,
    },
    entries: entries.map((e, idx) => ({
      rank: idx + 1,
      ...e,
    })),
  };
}
