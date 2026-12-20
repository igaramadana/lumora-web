import type { StaffRole } from '../types/lumora';

export function formatIdr(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  founder: 'Founder',
  developer: 'Developer',
  head_admin: 'Head Admin',
  admin: 'Admin',
  helper: 'Helper',
  donation_handler: 'Donation Handler',
  member: 'Citizen',
};

export const VEHICLE_CATEGORY_LABELS: Record<string, string> = {
  all: 'All Categories',
  class_c: 'Class C',
  class_b: 'Class B',
  class_a: 'Class A',
  class_s: 'Class S',
  limited: 'Limited',
  motorcycle: 'Motorcycle',
};

export const REPORT_CATEGORY_LABELS: Record<string, string> = {
  general: 'General',
  bug: 'Bug / Technical',
  player: 'Player Report',
  question: 'Question',
  other: 'Other',
};

export const REPORT_PRIORITY_LABELS: Record<number, string> = {
  0: 'Low',
  1: 'Normal',
  2: 'High',
  3: 'Urgent',
};

export const PATCH_CATEGORY_LABELS: Record<string, string> = {
  all: 'All Updates',
  major: 'Major Update',
  feature: 'New Feature',
  fix: 'Bug Fix',
  balance: 'Economy & Balance',
  maintenance: 'Maintenance',
};

export const IDEA_CATEGORY_LABELS: Record<string, string> = {
  all: 'All Categories',
  economy: 'Economy',
  jobs: 'Jobs & Careers',
  vehicles: 'Vehicles',
  police_ems: 'Police / EMS',
  gangs_pvp: 'Gangs & PvP',
  ui_qol: 'UI & QoL',
  other: 'Other',
};

export const IDEA_STATUS_LABELS: Record<string, string> = {
  all: 'All Ideas',
  open: 'Under Review',
  planned: 'Planned',
  in_progress: 'In Progress',
  shipped: 'Shipped',
  declined: 'Declined',
};
