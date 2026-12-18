import { useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, ShieldCheck, ArrowUpRight, Lightbulb, LogOut } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import { usePublicStore } from '../../stores/usePublicStore';
import { useSmoothScroll } from './SmoothScrollProvider';
import { gsap, useGSAP } from '../../lib/gsap';
import { cn } from '../../lib/cn';

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Features', to: '/#features' },
  { label: 'Leaderboard', to: '/leaderboard' },
  { label: 'Patch Notes', to: '/patch-notes' },
  { label: 'Ideas', to: '/ideas' },
  { label: 'Donation', to: '/donation' },
];

export function PublicLayout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { scrollTo } = useSmoothScroll();
  const { user, logout } = useAuthStore();
  const isPlayerAccount = user?.accessTier === 'player';
  const { cms } = usePublicStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const footerRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          '.footer-giant-wordmark',
          { yPercent: 34, autoAlpha: 0.25 },
          {
            yPercent: 16,
            autoAlpha: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: footerRef.current,
              start: 'top bottom',
              end: 'bottom bottom',
              scrub: 0.75,
            },
          }
        );
      });
      return () => mm.revert();
    },
    { scope: footerRef }
  );

  const handleHashClick = (e: MouseEvent<HTMLAnchorElement>, targetTo: string) => {
    const hash = targetTo.slice(1); // "#features"
    setMobileOpen(false);
    if (pathname === '/') {
      e.preventDefault();
      scrollTo(hash, -88);
    } else {
      e.preventDefault();
      navigate(targetTo);
    }
  };

  const footer = cms?.footer;

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      {cms?.announcement.enabled && cms.announcement.text ? (
        <div className="border-b border-white/10 bg-[#0b0b0f]">
          <div className="container-wrap flex flex-wrap items-center justify-center gap-x-3 gap-y-1 py-2 text-xs text-white/80">
            <span>{cms.announcement.text}</span>
            {cms.announcement.linkLabel && cms.announcement.linkUrl ? (
              <a
                href={cms.announcement.linkUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-violet-300 hover:text-violet-200 underline underline-offset-4"
              >
                {cms.announcement.linkLabel}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      <header className="sticky top-0 z-40 h-20 bg-black/75 backdrop-blur-md">
        <div className="container-wrap flex h-full items-center justify-between gap-2 sm:gap-4">
          <Link to="/" className="flex items-center gap-2 sm:gap-3 shrink-0">
            <img
              src="/brandlogo/logo_lumora_violet.svg"
              alt="Lumora Roleplay"
              className="h-7 w-auto sm:h-8"
            />
            <span className="text-base font-semibold tracking-[-0.02em] text-white sm:text-[17px]">
              Lumora
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="navbar-glass hidden lg:flex items-center gap-4 px-5 py-2.5 xl:gap-6 xl:px-6"
          >
            {NAV_LINKS.map((item) => {
              const active = item.to === '/' ? pathname === '/' : pathname === item.to;
              if (item.to.startsWith('/#')) {
                return (
                  <a
                    key={item.to}
                    href={item.to}
                    onClick={(e) => handleHashClick(e, item.to)}
                    className="whitespace-nowrap text-sm font-medium text-white/80 transition-colors hover:text-white xl:text-[15px]"
                  >
                    {item.label}
                  </a>
                );
              }
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'whitespace-nowrap text-sm font-medium transition-colors xl:text-[15px]',
                    active ? 'text-white' : 'text-white/75 hover:text-white'
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
            {!isPlayerAccount ? (
              <Link
                to={user ? '/panel' : '/login'}
                className="whitespace-nowrap text-sm font-medium text-violet-300 transition-colors hover:text-violet-200 xl:text-[15px]"
              >
                Staff Panel
              </Link>
            ) : null}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {user && !isPlayerAccount ? (
              <Link
                to="/panel"
                className="lumora-liquid-button whitespace-nowrap px-3 py-2 text-xs sm:px-4 sm:text-sm"
              >
                <span className="relative z-10 inline-flex items-center gap-2">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.globalName || user.username}
                      className="h-5 w-5 rounded-full object-cover"
                    />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  <span>Open Panel</span>
                </span>
              </Link>
            ) : user && isPlayerAccount ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/ideas"
                  className="glass-action whitespace-nowrap px-3 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm"
                >
                  <span className="relative z-10 inline-flex items-center gap-2">
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.globalName || user.username}
                        className="h-5 w-5 rounded-full object-cover"
                      />
                    ) : (
                      <Lightbulb className="h-4 w-4 text-violet-300" />
                    )}
                    <span className="max-w-[96px] truncate sm:max-w-[140px]">
                      {user.globalName || user.username}
                    </span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  aria-label="Sign out"
                  className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/5 text-white/70 hover:bg-rose-500/15 hover:text-rose-200 sm:inline-flex"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="lumora-liquid-button whitespace-nowrap px-3 py-2 text-xs sm:px-5 sm:py-2.5 sm:text-sm"
              >
                <span className="relative z-10 sm:hidden">Sign in</span>
                <span className="relative z-10 hidden sm:inline">Sign in with Discord</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen ? (
          <div className="border-b border-white/12 bg-[#060608] px-5 py-4 lg:hidden">
            <nav className="flex flex-col gap-3">
              {NAV_LINKS.map((item) =>
                item.to.startsWith('/#') ? (
                  <a
                    key={item.to}
                    href={item.to}
                    onClick={(e) => handleHashClick(e, item.to)}
                    className="rounded-xl px-3 py-2 text-base font-medium text-white/85 hover:bg-white/5"
                  >
                    {item.label}
                  </a>
                ) : (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-xl px-3 py-2 text-base font-medium text-white/85 hover:bg-white/5"
                  >
                    {item.label}
                  </Link>
                )
              )}
              {!isPlayerAccount ? (
                <Link
                  to={user ? '/panel' : '/login'}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl px-3 py-2 text-base font-medium text-violet-300 hover:bg-white/5"
                >
                  Staff Portal
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void logout();
                  }}
                  className="rounded-xl px-3 py-2 text-left text-base font-medium text-rose-300 hover:bg-white/5"
                >
                  Sign Out
                </button>
              )}
            </nav>
          </div>
        ) : null}
      </header>

      <main className="flex-1">{children}</main>

      <footer ref={footerRef} className="bg-black pt-8 overflow-hidden">
        <div className="container-wrap border-t border-white/20 py-14">
          <div className="flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-sm">
              <div className="flex items-center gap-3">
                <img
                  src="/brandlogo/logo_lumora_violet.svg"
                  alt="Lumora Roleplay"
                  className="h-7 w-auto"
                />
                <span className="text-base font-semibold tracking-tight text-white">
                  Lumora Roleplay
                </span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-white/64">
                {footer?.tagline || "Let's make a better roleplay community together."}
              </p>
              <p className="mt-5 text-xs text-white/45">
                © {new Date().getFullYear()} Lumora Roleplay · FiveM Roleplay Community.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:gap-16">
              <div>
                <h2 className="text-sm font-semibold text-white">Navigation</h2>
                <ul className="mt-4 space-y-2.5 text-sm text-white/70">
                  <li>
                    <Link to="/" className="hover:text-white transition-colors">
                      Home
                    </Link>
                  </li>
                  <li>
                    <Link to="/leaderboard" className="hover:text-white transition-colors">
                      City Leaderboards
                    </Link>
                  </li>
                  <li>
                    <Link to="/patch-notes" className="hover:text-white transition-colors">
                      Patch Notes
                    </Link>
                  </li>
                  <li>
                    <Link to="/ideas" className="hover:text-white transition-colors">
                      Community Ideas
                    </Link>
                  </li>
                  <li>
                    <Link to="/donation" className="hover:text-white transition-colors">
                      Donation Catalog
                    </Link>
                  </li>
                  <li>
                    <a
                      href="/#how-to-join"
                      onClick={(e) => handleHashClick(e, '/#how-to-join')}
                      className="hover:text-white transition-colors"
                    >
                      How to Join
                    </a>
                  </li>
                </ul>
              </div>

              <div>
                <h2 className="text-sm font-semibold text-white">Community</h2>
                <ul className="mt-4 space-y-2.5 text-sm text-white/70">
                  <li>
                    <a
                      href={footer?.discordUrl || 'https://discord.gg/lumorarp'}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-white transition-colors"
                    >
                      Official Discord
                    </a>
                  </li>
                  <li>
                    <a
                      href={footer?.cfxUrl || 'https://cfx.re/'}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-white transition-colors"
                    >
                      FiveM Server List
                    </a>
                  </li>
                  {footer?.instagramUrl ? (
                    <li>
                      <a
                        href={footer.instagramUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:text-white transition-colors"
                      >
                        Instagram
                      </a>
                    </li>
                  ) : null}
                </ul>
              </div>

              <div>
                <h2 className="text-sm font-semibold text-white">Staff Portal</h2>
                <ul className="mt-4 space-y-2.5 text-sm text-white/70">
                  <li>
                    <Link to="/login" className="hover:text-white transition-colors">
                      Discord Staff Login
                    </Link>
                  </li>
                  <li>
                    <Link to="/panel/reports" className="hover:text-white transition-colors">
                      Live Report Desk
                    </Link>
                  </li>
                  <li>
                    <Link to="/panel/admin/staff-kpi" className="hover:text-white transition-colors">
                      Staff Monitoring & KPI
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        <div className="pointer-events-none select-none overflow-hidden px-4" aria-hidden="true">
          <div className="footer-giant-wordmark gsap-gpu footer-text-gradient text-center font-bold tracking-[-0.04em] leading-[0.82] text-[clamp(72px,21vw,300px)]">
            LUMORA
          </div>
        </div>
      </footer>
    </div>
  );
}
