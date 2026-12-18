export type StaffRole =
  | 'founder'
  | 'developer'
  | 'head_admin'
  | 'admin'
  | 'helper'
  | 'donation_handler';
export type AccessTier = 'superadmin' | 'staff' | 'donation_handler';

export interface AuthUser {
  sessionId: number;
  discordId: string;
  username: string;
  globalName: string | null;
  avatarUrl: string | null;
  staffRole: StaffRole;
  accessTier: AccessTier;
}

export interface AuthSessionItem {
  id: number;
  isCurrent: boolean;
  userAgent: string;
  ipAddress: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

export interface LandingCmsData {
  announcement: {
    enabled: boolean;
    text: string;
    linkLabel: string;
    linkUrl: string;
  };
  hero: {
    badge: string;
    headlineAccent: string;
    headlineRest: string;
    subtitle: string;
    primaryCtaLabel: string;
    primaryCtaUrl: string;
    secondaryCtaLabel: string;
    secondaryCtaUrl: string;
    connectUrl: string;
    discordUrl: string;
    maxSlots: number;
  };
  ecosystemItems: Array<{ label: string; category: string }>;
  featuresSection: {
    title: string;
    subtitle: string;
    cards: Array<{
      id: string;
      title: string;
      description: string;
      tag: string;
      size: 'large' | 'standard';
    }>;
  };
  workflowSection: {
    title: string;
    subtitle: string;
    steps: Array<{
      number: string;
      title: string;
      description: string;
    }>;
  };
  donationPayment: {
    bankName: string;
    accountNumber: string;
    accountHolder: string;
    qrisNote: string;
    qrisImageUrl: string;
    deliveryNote: string;
  };
  bottomCta: {
    title: string;
    subtitle: string;
    buttonLabel: string;
    buttonUrl: string;
  };
  footer: {
    tagline: string;
    discordUrl: string;
    instagramUrl: string;
    tiktokUrl: string;
    cfxUrl: string;
  };
}

export interface LiveServerStatus {
  bridgeConnected: boolean;
  playerCount: number;
  onlineStaffCount: number;
  maxSlots: number;
  lastHeartbeatAt: string | null;
}

export interface DonationVehicle {
  id: number;
  name: string;
  spawnCode?: string;
  category: 'super' | 'sports' | 'jdm' | 'suv' | 'sedan' | 'motorcycle' | 'exclusive';
  priceIdr: number;
  stock: number | null;
  imageUrl: string | null;
  description: string;
  specs: Record<string, string>;
  isFeatured: boolean;
  isActive?: boolean;
}

export interface DonationOrder {
  id: number;
  orderCode: string;
  vehicleId: number;
  vehicleName: string;
  spawnCode: string;
  buyerName: string;
  buyerDiscord: string;
  citizenid: string;
  amountIdr: number;
  paymentMethod: string;
  proofUrl: string | null;
  buyerNote: string | null;
  status: 'pending' | 'verified' | 'delivered' | 'rejected';
  adminNote: string | null;
  reviewedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReportSummary {
  id: number;
  playerId: string;
  playerName: string;
  playerOnline: boolean;
  playerServerId: number | null;
  subject: string;
  category: string;
  description: string;
  status: 'open' | 'claimed' | 'resolved';
  claimedBy: string | null;
  claimedByName: string | null;
  priority: number;
  playerCoords: string | null;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface ReportMessage {
  id: number;
  reportId: number;
  senderId: string;
  senderName: string;
  senderType: 'player' | 'admin' | 'system';
  message: string;
  imageUrl: string | null;
  createdAt: string;
}

export interface ReportNote {
  id: number;
  adminId: string;
  adminName: string;
  note: string;
  createdAt: string;
}

export interface ReportDetail {
  report: ReportSummary;
  messages: ReportMessage[];
  reportNotes: ReportNote[];
  playerNotes: ReportNote[];
  playerHistory: Array<{
    id: number;
    subject: string;
    category: string;
    status: string;
    priority: number;
    createdAt: string;
  }>;
  playerIdentifiers: {
    license?: string | null;
    steam?: string | null;
    discord?: string | null;
    fivem?: string | null;
  };
}

export interface StaffKpiConfig {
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

export interface StaffShiftRecord {
  id: number;
  discordId?: string;
  staffName: string;
  staffRole: StaffRole;
  citizenid?: string | null;
  serverId: number | null;
  clockInAt: string;
  clockOutAt: string | null;
  durationSec: number;
  endReason: string;
}

export interface StaffKpiAnalyticsResponse {
  periodDays: number;
  bridge: {
    connected: boolean;
    playerCount: number;
    onlineStaffCount: number;
  };
  config: StaffKpiConfig;
  summary: {
    onShiftCount: number;
    totalTrackedStaff: number;
    totalShiftHours: number;
    totalReportsResolved: number;
    avgKpiScore: number;
    targetMetCount: number;
    totalEstimatedPayrollIdr: number;
  };
  staff: StaffKpiRow[];
  dailyTrend: Array<{
    date: string;
    shiftHours: number;
    reportsResolved: number;
    activeStaff: number;
  }>;
  recentShifts: StaffShiftRecord[];
}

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

export interface PublicLeaderboardsData {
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

export interface StaffLeaderboardEntry {
  rank: number;
  discordId: string;
  staffName: string;
  staffRole: StaffRole;
  isOnShift: boolean;
  totalShiftHours: number;
  shiftCount: number;
  activeDays: number;
  reportsClaimed: number;
  reportsResolved: number;
  avgResolveMinutes: number | null;
  webRepliesCount: number;
  kpiScore: number;
  payrollTier: 'A' | 'B' | 'C';
}

export interface StaffLeaderboardResponse {
  periodDays: number;
  sortBy: 'kpi' | 'hours' | 'reports';
  summary: {
    onShiftCount: number;
    totalTrackedStaff: number;
    totalShiftHours: number;
    totalReportsResolved: number;
    avgKpiScore: number;
  };
  entries: StaffLeaderboardEntry[];
}

export type PatchNoteCategory = 'major' | 'feature' | 'fix' | 'balance' | 'maintenance';
export type PatchNoteStatus = 'draft' | 'published';

export interface PatchNoteSections {
  added: string[];
  improved: string[];
  fixed: string[];
  removed: string[];
}

export interface PatchNoteItem {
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
  discordJumpUrl: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatchNotesDiscordSettings {
  channelId: string;
  mentionMode: 'none' | 'role' | 'everyone';
  mentionRoleId: string;
  mentionRoleLabel: string;
  autoPostOnPublish: boolean;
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

export interface PublicPatchNotesResponse {
  notes: PatchNoteItem[];
  totalPublished: number;
  latestVersion: string | null;
  latestPublishedAt: string | null;
  categoryCounts: Record<string, number>;
}
