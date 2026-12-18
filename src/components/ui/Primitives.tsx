import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { STAFF_ROLE_LABELS } from '../../lib/format';
import type { StaffRole } from '../../types/lumora';
import { useToastStore } from '../../stores/useToastStore';

export function SpecularCard({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn('specular-card overflow-hidden', className)}>{children}</div>;
}

export function LiquidButton({
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        'lumora-liquid-button cursor-pointer px-5 py-2.5 text-sm leading-5 disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
    >
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </button>
  );
}

export function GlassButton({
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        'glass-action cursor-pointer px-4 py-2.5 text-sm font-medium leading-5 disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
    >
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </button>
  );
}

export function RoleBadge({ role }: { role: StaffRole }) {
  const styles: Record<StaffRole, string> = {
    founder: 'border-violet-400/35 bg-violet-500/18 text-violet-200',
    developer: 'border-sky-400/35 bg-sky-500/18 text-sky-200',
    head_admin: 'border-amber-400/35 bg-amber-500/18 text-amber-200',
    admin: 'border-emerald-400/35 bg-emerald-500/18 text-emerald-200',
    helper: 'border-white/20 bg-white/10 text-white/85',
    donation_handler: 'border-fuchsia-400/35 bg-fuchsia-500/18 text-fuchsia-200',
    member: 'border-white/15 bg-white/8 text-white/75',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        styles[role]
      )}
    >
      {STAFF_ROLE_LABELS[role] || role}
    </span>
  );
}

export function StatusBadge({
  status,
}: {
  status:
    | 'open'
    | 'claimed'
    | 'resolved'
    | 'pending'
    | 'verified'
    | 'delivered'
    | 'rejected'
    | 'active'
    | 'published'
    | 'draft'
    | 'approved'
    | 'declined';
}) {
  const map: Record<string, { label: string; cls: string }> = {
    open: { label: 'Open', cls: 'border-sky-400/30 bg-sky-500/15 text-sky-300' },
    claimed: { label: 'Claimed', cls: 'border-amber-400/30 bg-amber-500/15 text-amber-300' },
    resolved: { label: 'Resolved', cls: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300' },
    pending: { label: 'Pending Review', cls: 'border-amber-400/30 bg-amber-500/15 text-amber-300' },
    verified: { label: 'Verified', cls: 'border-sky-400/30 bg-sky-500/15 text-sky-300' },
    delivered: { label: 'Delivered', cls: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300' },
    rejected: { label: 'Rejected', cls: 'border-rose-400/30 bg-rose-500/15 text-rose-300' },
    active: { label: 'On Shift', cls: 'border-emerald-400/35 bg-emerald-500/18 text-emerald-300' },
    published: { label: 'Published', cls: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300' },
    draft: { label: 'Draft', cls: 'border-amber-400/30 bg-amber-500/15 text-amber-300' },
    approved: { label: 'Approved', cls: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300' },
    declined: { label: 'Declined', cls: 'border-rose-400/30 bg-rose-500/15 text-rose-300' },
  };
  const info = map[status] || { label: status, cls: 'border-white/15 bg-white/10 text-white/80' };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        info.cls
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {info.label}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0F0F0F] px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-white/5 text-violet-300">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-white">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-white/64">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ToastViewport() {
  const { items, dismiss } = useToastStore();
  if (items.length === 0) return null;

  return (
    <div
      className="fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2.5"
      aria-live="polite"
    >
      {items.map((item) => (
        <div
          key={item.id}
          className={cn(
            'specular-card flex items-start gap-3 p-4 shadow-2xl',
            item.tone === 'error' && 'bg-[#1a1014]',
            item.tone === 'success' && 'bg-[#0f1814]'
          )}
        >
          {item.tone === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          ) : item.tone === 'error' ? (
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          ) : (
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-violet-400" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">{item.title}</p>
            {item.description ? (
              <p className="mt-0.5 text-xs text-white/70">{item.description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => dismiss(item.id)}
            aria-label="Dismiss notification"
            className="rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
