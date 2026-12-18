import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldCheck, AlertTriangle, LogIn, Wrench } from 'lucide-react';
import { PublicLayout } from '../components/layout/PublicLayout';
import { GlassButton, LiquidButton, SpecularCard } from '../components/ui/Primitives';
import { useAuthStore } from '../stores/useAuthStore';
import { useToastStore } from '../stores/useToastStore';
import { gsap, useGSAP } from '../lib/gsap';
import type { StaffRole } from '../types/lumora';

const ERROR_MESSAGES: Record<string, string> = {
  oauth_not_configured:
    'DISCORD_CLIENT_SECRET is not set in the server .env file yet. Add it from the Discord Developer Portal to enable production OAuth2.',
  invalid_state: 'OAuth2 session expired or state mismatch. Please try signing in again.',
  not_in_guild: 'Your Discord account was not found in the official Lumora Roleplay Discord server.',
  no_staff_role:
    'Your Discord account does not have an authorized Lumora role (Founder, Developer, Head Admin, Admin, Helper, or Donation Handler).',
  oauth_failed: 'Failed to complete Discord authentication. Verify your Redirect URI configuration.',
};

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user, discordOAuthConfigured, devAuthEnabled, fetchConfig, devLogin } = useAuthStore();
  const pushToast = useToastStore((s) => s.push);
  const cardRef = useRef<HTMLDivElement>(null);

  const [discordIdInput, setDiscordIdInput] = useState('');
  const [previewRole, setPreviewRole] = useState<StaffRole>('founder');
  const [submitting, setSubmitting] = useState(false);

  const errorCode = params.get('error');
  const rawNext = params.get('next') || '';
  const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '';

  useEffect(() => {
    void fetchConfig();
  }, [fetchConfig]);

  useEffect(() => {
    if (user) {
      const defaultDest =
        user.accessTier === 'player'
          ? '/ideas'
          : user.accessTier === 'donation_handler'
            ? '/panel/admin/donation'
            : '/panel/reports';
      const target =
        safeNext && !(user.accessTier === 'player' && safeNext.startsWith('/panel'))
          ? safeNext
          : defaultDest;
      navigate(target, { replace: true });
    }
  }, [user, navigate, safeNext]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.login-card-animate', {
          y: 26,
          scale: 0.98,
          autoAlpha: 0,
          duration: 0.7,
          ease: 'power3.out',
          clearProps: 'transform,opacity,visibility',
        });
      });
      return () => mm.revert();
    },
    { scope: cardRef }
  );

  const handleGuildIdLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!discordIdInput.trim()) return;
    setSubmitting(true);
    try {
      await devLogin({ discordId: discordIdInput.trim() });
      pushToast({ tone: 'success', title: 'Signed in via live Discord Guild role verification' });
      navigate('/panel');
    } catch (err) {
      pushToast({ tone: 'error', title: 'Verification failed', description: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRolePreview = async (role: StaffRole) => {
    setSubmitting(true);
    try {
      await devLogin({ previewRole: role });
      pushToast({ tone: 'info', title: `Signed in with local dev role (${role})` });
      const dest =
        role === 'member'
          ? '/ideas'
          : role === 'donation_handler'
            ? '/panel/admin/donation'
            : '/panel/reports';
      navigate(safeNext && !(role === 'member' && safeNext.startsWith('/panel')) ? safeNext : dest);
    } catch (err) {
      pushToast({ tone: 'error', title: 'Sign-in failed', description: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <section ref={cardRef} className="py-16 lg:py-24">
        <div className="container-wrap flex justify-center">
          <SpecularCard className="login-card-animate w-full max-w-md p-7">
            <div className="text-center">
              <img
                src="/brandlogo/logo_lumora_violet.svg"
                alt="Lumora Roleplay"
                className="mx-auto h-11 w-auto"
              />
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">
                Lumora Discord Sign-In
              </h1>
              <p className="mt-2 text-sm text-white/66">
                Sign in with your Lumora Discord account to submit and upvote community ideas, or access the Staff Portal if you hold a staff role.
              </p>
            </div>

            {errorCode && ERROR_MESSAGES[errorCode] ? (
              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{ERROR_MESSAGES[errorCode]}</span>
              </div>
            ) : null}

            <div className="mt-6 space-y-3 rounded-xl border border-white/10 bg-[#0B0B0F] p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-violet-300">Superadmin</span>
                <span className="text-white/75">Founder, Developer, Head Admin</span>
              </div>
              <div className="h-px bg-white/8" />
              <div className="flex items-center justify-between">
                <span className="font-semibold text-fuchsia-300">Donation Handler</span>
                <span className="text-white/75">Landing CMS & Vehicle Donation</span>
              </div>
              <div className="h-px bg-white/8" />
              <div className="flex items-center justify-between">
                <span className="font-semibold text-emerald-300">Staff Panel</span>
                <span className="text-white/75">Admin, Helper</span>
              </div>
              <div className="h-px bg-white/8" />
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sky-300">Lumora Citizens</span>
                <span className="text-white/75">Submit & Upvote Feature Ideas</span>
              </div>
            </div>

            <div className="mt-6">
              <a
                href={
                  safeNext
                    ? `/api/auth/discord?next=${encodeURIComponent(safeNext)}`
                    : '/api/auth/discord'
                }
                className="lumora-liquid-button w-full py-3 text-sm font-medium"
              >
                <span className="relative z-10 inline-flex items-center gap-2">
                  <LogIn className="h-4 w-4" />
                  Sign in with Discord OAuth2
                </span>
              </a>
              {!discordOAuthConfigured ? (
                <p className="mt-2.5 text-center text-xs text-amber-300/90">
                  Set <code className="font-mono">DISCORD_CLIENT_SECRET</code> in <code className="font-mono">.env</code> to activate production OAuth2 sign-in.
                </p>
              ) : null}
            </div>

            {devAuthEnabled ? (
              <div className="mt-7 border-t border-white/10 pt-6">
                <div className="flex items-center gap-2 text-xs font-semibold text-white/80">
                  <Wrench className="h-3.5 w-3.5 text-violet-300" />
                  <span>Local Development Mode</span>
                </div>
                <p className="mt-1 text-xs text-white/55">
                  Verify a real Discord User ID against the Lumora Guild Bot API, or preview a role locally before configuring OAuth2.
                </p>

                <form onSubmit={handleGuildIdLogin} className="mt-4 flex gap-2">
                  <input
                    type="text"
                    value={discordIdInput}
                    onChange={(e) => setDiscordIdInput(e.target.value)}
                    placeholder="Discord User ID (17-22 digits)"
                    aria-label="Discord User ID"
                    className="flex-1 rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-2 font-mono text-xs text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                  />
                  <GlassButton type="submit" disabled={submitting} className="px-3.5 py-2 text-xs">
                    Verify Guild
                  </GlassButton>
                </form>

                <div className="mt-4 flex items-center gap-2">
                  <select
                    value={previewRole}
                    onChange={(e) => setPreviewRole(e.target.value as StaffRole)}
                    aria-label="Select local preview role"
                    className="flex-1 rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-2 text-xs text-white focus:border-violet-400/60 focus:outline-none"
                  >
                    <option value="founder">Superadmin (Founder)</option>
                    <option value="developer">Superadmin (Developer)</option>
                    <option value="head_admin">Superadmin (Head Admin)</option>
                    <option value="admin">Staff (Admin)</option>
                    <option value="helper">Staff (Helper)</option>
                    <option value="donation_handler">CMS Only (Donation Handler)</option>
                    <option value="member">Lumora Citizen (Player)</option>
                  </select>
                  <LiquidButton
                    type="button"
                    disabled={submitting}
                    onClick={() => handleRolePreview(previewRole)}
                    className="px-4 py-2 text-xs"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Preview Role
                  </LiquidButton>
                </div>
              </div>
            ) : null}
          </SpecularCard>
        </div>
      </section>
    </PublicLayout>
  );
}
