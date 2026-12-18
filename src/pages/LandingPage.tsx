import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Car,
  ChevronUp,
  Crosshair,
  Fish,
  Lightbulb,
  MessageSquare,
  Radio,
  Shield,
  Trophy,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { PublicLayout } from '../components/layout/PublicLayout';
import { SpecularCard } from '../components/ui/Primitives';
import { usePublicStore } from '../stores/usePublicStore';
import {
  formatIdr,
  IDEA_CATEGORY_LABELS,
  IDEA_STATUS_LABELS,
  VEHICLE_CATEGORY_LABELS,
} from '../lib/format';
import { attachQuickSpotlight, gsap, ScrollTrigger, useGSAP } from '../lib/gsap';

export function LandingPage() {
  const { cms, server, featuredVehicles, topIdeas, totalIdeasCount, loadingLanding, fetchLanding } =
    usePublicStore();
  const rootRef = useRef<HTMLDivElement>(null);
  const previewFrameRef = useRef<HTMLDivElement>(null);
  const previewSpotlightRef = useRef<HTMLDivElement>(null);
  const marqueeTrackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void fetchLanding();
  }, [fetchLanding]);

  useGSAP(
    () => {
      if (!cms) return;
      const mm = gsap.matchMedia();

      mm.add(
        {
          isDesktop: '(min-width: 1024px)',
          reduceMotion: '(prefers-reduced-motion: reduce)',
        },
        (context) => {
          const { isDesktop, reduceMotion } = context.conditions || {};
          if (reduceMotion) return;

          const cleanups: Array<() => void> = [];

          // 1. Hero Entrance Choreography (Timeline, autoAlpha + GPU transforms only)
          const heroTl = gsap.timeline({ defaults: { ease: 'power3.out' } });
          heroTl
            .from('.hero-badge', {
              y: 18,
              autoAlpha: 0,
              duration: 0.6,
              clearProps: 'transform,opacity,visibility',
            })
            .from(
              '.hero-title',
              {
                y: 34,
                autoAlpha: 0,
                duration: 0.85,
                ease: 'power4.out',
                clearProps: 'transform,opacity,visibility',
              },
              '-=0.4'
            )
            .from(
              '.hero-subtitle',
              {
                y: 22,
                autoAlpha: 0,
                duration: 0.7,
                clearProps: 'transform,opacity,visibility',
              },
              '-=0.55'
            )
            .from(
              '.hero-cta',
              {
                y: 18,
                autoAlpha: 0,
                duration: 0.6,
                stagger: 0.08,
                clearProps: 'transform,opacity,visibility',
              },
              '-=0.5'
            )
            .from(
              '.hero-preview-shell',
              {
                y: 44,
                scale: 0.96,
                autoAlpha: 0,
                duration: 0.95,
                ease: 'power3.out',
                clearProps: 'opacity,visibility',
              },
              '-=0.45'
            );

          // 2. Hero Ambient Glow + Telemetry Frame Scrubbed Parallax (top-to-bottom order)
          gsap.to('.hero-ambient-glow', {
            yPercent: -18,
            scale: 1.08,
            ease: 'none',
            scrollTrigger: {
              trigger: '.hero-section',
              start: 'top top',
              end: 'bottom top',
              scrub: 0.9,
            },
          });

          if (isDesktop) {
            gsap.fromTo(
              '.hero-preview-shell',
              { y: 0, scale: 1 },
              {
                y: -26,
                scale: 1.015,
                ease: 'none',
                immediateRender: false,
                scrollTrigger: {
                  trigger: '.hero-preview-shell',
                  start: 'top 75%',
                  end: 'bottom top',
                  scrub: 0.85,
                },
              }
            );
          }

          // 3. 60fps Cursor Spotlight inside Live Telemetry Frame via gsap.quickTo()
          if (previewFrameRef.current && previewSpotlightRef.current && isDesktop) {
            cleanups.push(attachQuickSpotlight(previewFrameRef.current, previewSpotlightRef.current));
          }

          // 4. Seamless Infinite Ecosystem Marquee with gentle hover slowdown
          if (marqueeTrackRef.current) {
            const marqueeTween = gsap.to(marqueeTrackRef.current, {
              xPercent: -50,
              duration: 28,
              ease: 'none',
              repeat: -1,
            });
            const trackEl = marqueeTrackRef.current;
            const onEnter = () => gsap.to(marqueeTween, { timeScale: 0.2, duration: 0.45 });
            const onLeave = () => gsap.to(marqueeTween, { timeScale: 1, duration: 0.45 });
            trackEl.addEventListener('pointerenter', onEnter);
            trackEl.addEventListener('pointerleave', onLeave);
            cleanups.push(() => {
              trackEl.removeEventListener('pointerenter', onEnter);
              trackEl.removeEventListener('pointerleave', onLeave);
            });
          }

          // 5. Section Headers Reveal
          gsap.utils.toArray<HTMLElement>('.section-heading-reveal').forEach((heading) => {
            gsap.from(heading, {
              y: 26,
              autoAlpha: 0,
              duration: 0.75,
              ease: 'power3.out',
              clearProps: 'transform,opacity,visibility',
              scrollTrigger: {
                trigger: heading,
                start: 'top 86%',
                once: true,
              },
            });
          });

          // 6. Batched Stagger Entrances for Bento Cards, Featured Vehicles & Workflow Steps
          const batchSelectors = ['.bento-card-reveal', '.vehicle-card-reveal', '.step-card-reveal'];
          for (const selector of batchSelectors) {
            const targets = gsap.utils.toArray<HTMLElement>(selector);
            if (targets.length === 0) continue;
            gsap.set(targets, { autoAlpha: 0, y: 34, scale: 0.985 });
            ScrollTrigger.batch(targets, {
              interval: 0.08,
              batchMax: 4,
              start: 'top 87%',
              once: true,
              onEnter: (batch) =>
                gsap.to(batch, {
                  autoAlpha: 1,
                  y: 0,
                  scale: 1,
                  duration: 0.72,
                  stagger: 0.09,
                  ease: 'power3.out',
                  overwrite: true,
                  clearProps: 'transform,opacity,visibility',
                }),
            });
          }

          // 7. Scrubbed Vertical Parallax on Oversized Workflow Step Numerals (1-4)
          gsap.utils.toArray<HTMLElement>('.workflow-numeral').forEach((num) => {
            gsap.fromTo(
              num,
              { y: 24 },
              {
                y: -14,
                ease: 'none',
                scrollTrigger: {
                  trigger: num.parentElement,
                  start: 'top bottom',
                  end: 'bottom top',
                  scrub: 0.75,
                },
              }
            );
          });

          // 8. Bottom Planetary Violet Horizon Arc Scrub Expansion
          gsap.fromTo(
            '.horizon-arc-glow',
            { scaleX: 0.85, y: 36, autoAlpha: 0.55 },
            {
              scaleX: 1.04,
              y: -8,
              autoAlpha: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: '.horizon-cta-section',
                start: 'top bottom',
                end: 'bottom bottom',
                scrub: 0.9,
              },
            }
          );

          ScrollTrigger.refresh();

          return () => {
            cleanups.forEach((fn) => fn());
          };
        }
      );

      return () => mm.revert();
    },
    { scope: rootRef, dependencies: [Boolean(cms), featuredVehicles.length] }
  );

  if (loadingLanding && !cms) {
    return (
      <PublicLayout>
        <div className="container-wrap py-32" role="status" aria-label="Loading Lumora homepage">
          <div className="mx-auto max-w-2xl space-y-4 text-center">
            <div className="mx-auto h-6 w-52 animate-pulse motion-reduce:animate-none rounded-full bg-white/10" />
            <div className="mx-auto h-12 w-full animate-pulse motion-reduce:animate-none rounded-2xl bg-white/10" />
            <div className="mx-auto h-5 w-4/5 animate-pulse motion-reduce:animate-none rounded-xl bg-white/5" />
          </div>
        </div>
      </PublicLayout>
    );
  }

  const hero = cms?.hero;
  const features = cms?.featuresSection;
  const workflow = cms?.workflowSection;
  const bottomCta = cms?.bottomCta;
  const leadFeature = features?.cards[0];
  const secondaryFeatures = features?.cards.slice(1) || [];
  const ecoItems = cms?.ecosystemItems || [];

  return (
    <PublicLayout>
      <div ref={rootRef}>
        {/* HERO SECTION */}
        <section className="hero-section relative overflow-hidden pt-16 pb-16 lg:pt-[104px] lg:pb-24">
          <div
            aria-hidden="true"
            className="hero-ambient-glow gsap-gpu pointer-events-none absolute top-[300px] left-1/2 -z-0 h-[420px] w-[760px] -translate-x-1/2 rounded-full bg-violet-600/22 blur-[120px]"
          />

          <div className="container-wrap relative z-10">
            <div className="mx-auto max-w-[780px] text-center">
              <div className="hero-badge inline-flex items-center gap-2 rounded-full border border-violet-400/25 bg-violet-500/10 px-4 py-1.5 text-xs font-medium text-violet-200">
                <Radio className="h-3.5 w-3.5 text-violet-300" />
                <span>{hero?.badge || 'FiveM Roleplay Community · Qbox Framework'}</span>
              </div>

              <h1 className="hero-title mt-6 text-4xl font-bold leading-[1.18] tracking-[-0.025em] text-white sm:text-5xl lg:text-[52px] lg:leading-[64px]">
                <span className="hero-accent-gradient">{hero?.headlineAccent || 'Lumora Roleplay'}</span>{' '}
                <span>{hero?.headlineRest || 'Serious storytelling powered by modern server infrastructure.'}</span>
              </h1>

              <p className="hero-subtitle mx-auto mt-5 max-w-[680px] text-base leading-relaxed text-white/78 lg:text-[18px]">
                {hero?.subtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
                <a
                  href={hero?.primaryCtaUrl || 'https://cfx.re/'}
                  target="_blank"
                  rel="noreferrer"
                  className="hero-cta lumora-liquid-button px-6 py-3 text-[15px]"
                >
                  <span className="relative z-10 inline-flex items-center gap-2">
                    <span>{hero?.primaryCtaLabel || 'Connect to Server'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </a>

                <Link
                  to={hero?.secondaryCtaUrl || '/donation'}
                  className="hero-cta glass-action px-6 py-3 text-[15px] font-medium"
                >
                  <span className="relative z-10">{hero?.secondaryCtaLabel || 'Browse Donation Catalog'}</span>
                </Link>
              </div>
            </div>

            {/* Framed Live Server Preview (Sokudo 6px border-white/10 + gsap.quickTo spotlight) */}
            <div className="hero-preview-shell gsap-gpu mx-auto mt-14 max-w-[1120px] lg:mt-[84px]">
              <div
                ref={previewFrameRef}
                className="relative overflow-hidden rounded-[18px] border-[6px] border-white/10 bg-white/8 p-1.5 shadow-[0_32px_90px_rgba(0,0,0,0.85)]"
              >
                <div ref={previewSpotlightRef} className="lumora-spotlight" aria-hidden="true" />
                <div className="relative z-10 overflow-hidden rounded-[12px] border border-white/10 bg-[#0B0B0F]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#060608] px-5 py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src="/brandlogo/logo_lumora_violet.svg"
                        alt=""
                        className="h-5 w-auto"
                      />
                      <span className="font-mono text-xs font-medium text-white/80">
                        lumora-roleplay · live telemetry
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      {server?.bridgeConnected ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-300">
                          <Wifi className="h-3.5 w-3.5" />
                          Bridge Connected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-2.5 py-0.5 font-medium text-white/70">
                          <WifiOff className="h-3.5 w-3.5" />
                          Awaiting FiveM Bridge
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-6 p-6 lg:grid-cols-12 lg:p-8">
                    <div className="flex flex-col justify-between gap-6 lg:col-span-5">
                      <div className="flex items-center gap-4">
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-violet-400/25 bg-[#141414] p-2">
                          <img
                            src="/brandlogo/lumora-logo-only-transparent.gif"
                            alt="Animated Lumora Crest"
                            className="h-12 w-12 object-contain"
                          />
                        </div>
                        <div>
                          <p className="text-xs font-medium text-violet-300">FiveM Server Status</p>
                          <h2 className="text-xl font-semibold text-white">Lumora Roleplay</h2>
                          <p className="text-xs text-white/60">Qbox Core, Discord Allowlist</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl border border-white/10 bg-[#141414] p-4">
                          <div className="flex items-center gap-2 text-xs text-white/60">
                            <Users className="h-3.5 w-3.5 text-violet-300" />
                            <span>Players Online</span>
                          </div>
                          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
                            {server?.playerCount ?? 0}
                            <span className="text-sm font-normal text-white/45">
                              {' '}
                              / {server?.maxSlots ?? 64}
                            </span>
                          </p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-[#141414] p-4">
                          <div className="flex items-center gap-2 text-xs text-white/60">
                            <Shield className="h-3.5 w-3.5 text-emerald-400" />
                            <span>Staff On Duty</span>
                          </div>
                          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
                            {server?.onlineStaffCount ?? 0}
                            <span className="text-sm font-normal text-white/45"> active</span>
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
                      <div className="rounded-xl border border-white/10 bg-[#121218] p-4">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs text-violet-300">/report to Web Desk</span>
                          <MessageSquare className="h-4 w-4 text-white/50" />
                        </div>
                        <p className="mt-3 text-sm font-semibold text-white">
                          Reply to Reports Without Launching FiveM
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-white/64">
                          Helpers and Admins can claim, inspect, and respond to live in-game player tickets directly from the web portal via our HMAC-authenticated WebSocket bridge.
                        </p>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#121218] p-4">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs text-emerald-300">Auto Clock-In/Out</span>
                          <Radio className="h-4 w-4 text-white/50" />
                        </div>
                        <p className="mt-3 text-sm font-semibold text-white">
                          Staff Shift Tracking & Payroll KPI
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-white/64">
                          Duty sessions start and end automatically when staff enter or leave the city, feeding transparent payroll KPI analytics for Founders and Head Admins.
                        </p>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#121218] p-4 sm:col-span-2 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <p className="text-xs font-medium text-white/60">Support Server Operations</p>
                          <p className="mt-0.5 text-sm font-semibold text-white">
                            Explore the official vehicle donation catalog and track order status
                          </p>
                        </div>
                        <Link
                          to="/donation"
                          className="glass-action px-4 py-2 text-xs font-semibold"
                        >
                          <span className="relative z-10 inline-flex items-center gap-1.5">
                            <Car className="h-3.5 w-3.5 text-violet-300" />
                            Open Catalog
                          </span>
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SEAMLESS INFINITE ECOSYSTEM MARQUEE */}
        <section className="py-10">
          <div className="container-wrap">
            <div className="section-heading-reveal text-center">
              <h2 className="text-2xl font-semibold tracking-[-0.02em] text-white lg:text-[30px]">
                Built on a battle-tested FiveM architecture
              </h2>
              <p className="mt-2 text-sm text-white/64">
                Tightly synchronized across Qbox Core, Discord Guild permissions, and the Lumora Web Portal.
              </p>
            </div>

            <div className="edge-fade-mask mx-auto mt-8 max-w-[1160px] overflow-hidden py-1">
              <div ref={marqueeTrackRef} className="gsap-gpu flex w-max items-center gap-3">
                {[...ecoItems, ...ecoItems].map((item, idx) => (
                  <div
                    key={`${item.label}-${idx}`}
                    className="flex shrink-0 items-center gap-2.5 rounded-full border border-white/10 bg-[#141414] px-4 py-2"
                  >
                    <span className="text-sm font-medium text-white">{item.label}</span>
                    <span className="font-mono text-[11px] text-white/45">{item.category}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* BENTO FEATURE GRID */}
        <section id="features" className="py-20">
          <div className="container-wrap">
            <div className="section-heading-reveal mx-auto max-w-[760px] text-center">
              <h2 className="text-3xl font-semibold leading-tight tracking-[-0.02em] text-white lg:text-[40px] lg:leading-[52px]">
                {features?.title}
              </h2>
              <p className="mt-4 text-base text-white/70">{features?.subtitle}</p>
            </div>

            <div className="mt-14 grid gap-6 lg:grid-cols-12">
              {leadFeature ? (
                <SpecularCard className="bento-card-reveal lg:col-span-7 flex flex-col justify-between">
                  <div className="p-6 lg:p-7">
                    <span className="font-mono text-xs font-medium text-violet-300">
                      {leadFeature.tag}
                    </span>
                    <h3 className="mt-2 text-xl font-semibold text-white">{leadFeature.title}</h3>
                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/64">
                      {leadFeature.description}
                    </p>
                  </div>
                  <div className="pl-6 pt-2">
                    <div className="rounded-tl-2xl border-t border-l border-white/10 bg-[#0F0F0F] p-5">
                      <div className="flex items-center justify-between border-b border-white/8 pb-3 text-xs">
                        <span className="font-mono text-white/80">Ticket #104 · Technical Support</span>
                        <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
                          Web Bridge Live
                        </span>
                      </div>
                      <div className="mt-4 space-y-2.5 text-xs">
                        <div className="max-w-[82%] rounded-xl border border-white/8 bg-[#16161d] p-3 text-white/80">
                          <span className="block text-[11px] font-semibold text-white/50">
                            Citizen (In-Game)
                          </span>
                          My vehicle is stuck inside the central garage after reconnecting.
                        </div>
                        <div className="ml-auto max-w-[82%] rounded-xl border border-violet-400/25 bg-violet-500/12 p-3 text-violet-100">
                          <span className="block text-[11px] font-semibold text-violet-300">
                            Lumora Staff [Web]
                          </span>
                          Claimed from the web desk. Please re-open the central garage in a moment and your vehicle will be cleared.
                        </div>
                      </div>
                    </div>
                  </div>
                </SpecularCard>
              ) : null}

              <div className="grid gap-6 lg:col-span-5">
                {secondaryFeatures.slice(0, 2).map((card) => (
                  <SpecularCard
                    key={card.id}
                    className="bento-card-reveal p-6 flex flex-col justify-between"
                  >
                    <div>
                      <span className="font-mono text-xs font-medium text-violet-300">
                        {card.tag}
                      </span>
                      <h3 className="mt-2 text-lg font-semibold text-white">{card.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/64">
                        {card.description}
                      </p>
                    </div>
                  </SpecularCard>
                ))}
              </div>

              {secondaryFeatures.slice(2).map((card) => (
                <SpecularCard key={card.id} className="bento-card-reveal lg:col-span-6 p-6 lg:p-7">
                  <span className="font-mono text-xs font-medium text-violet-300">
                    {card.tag}
                  </span>
                  <h3 className="mt-2 text-lg font-semibold text-white">{card.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/64">{card.description}</p>
                </SpecularCard>
              ))}
            </div>
          </div>
        </section>

        {/* COMPACT LEADERBOARD TEASER -> /leaderboard */}
        <section className="py-12">
          <div className="container-wrap">
            <SpecularCard className="section-heading-reveal p-6 lg:p-8">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-xl">
                  <div className="inline-flex items-center gap-2 font-mono text-xs font-medium text-violet-300">
                    <Trophy className="h-3.5 w-3.5" />
                    <span>Live City Standings</span>
                  </div>
                  <h2 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-white lg:text-3xl">
                    PvP Arena Rankings & Fishing Masters
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-white/68">
                    Inspect the Top 25 fighters, crew standings, Fishdex collectors, and heaviest catch trophy records synced directly from the live server.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    to="/leaderboard?tab=pvp"
                    className="lumora-liquid-button px-5 py-2.5 text-sm"
                  >
                    <span className="relative z-10 inline-flex items-center gap-2">
                      <Crosshair className="h-4 w-4" />
                      PvP Arena
                    </span>
                  </Link>
                  <Link
                    to="/leaderboard?tab=fishing"
                    className="glass-action px-5 py-2.5 text-sm font-medium"
                  >
                    <span className="relative z-10 inline-flex items-center gap-2">
                      <Fish className="h-4 w-4 text-violet-300" />
                      Fishing Masters
                    </span>
                  </Link>
                </div>
              </div>
            </SpecularCard>
          </div>
        </section>

        {/* FEATURED VEHICLE DONATION SHOWCASE */}
        <section className="py-20">
          <div className="container-wrap">
            <div className="section-heading-reveal flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-xl">
                <span className="font-mono text-xs font-medium text-violet-300">
                  Official Vehicle Catalog
                </span>
                <h2 className="mt-2 text-3xl font-semibold tracking-[-0.02em] text-white lg:text-[40px] lg:leading-[50px]">
                  Vehicle donations with transparent delivery tracking
                </h2>
                <p className="mt-3 text-base text-white/68">
                  Every donation vehicle is managed directly by Superadmins through the Lumora CMS. Pick a vehicle, submit your manual transfer receipt, and track approval with your order code.
                </p>
              </div>
              <Link to="/donation" className="glass-action self-start px-5 py-2.5 text-sm font-medium">
                <span className="relative z-10 inline-flex items-center gap-2">
                  View Full Catalog
                  <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            </div>

            {featuredVehicles.length > 0 ? (
              <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {featuredVehicles.map((v) => (
                  <SpecularCard key={v.id} className="vehicle-card-reveal flex flex-col">
                    <div className="aspect-[16/10] w-full overflow-hidden bg-[#0F0F0F] border-b border-white/8">
                      {v.imageUrl ? (
                        <img
                          src={v.imageUrl}
                          alt={v.name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-white/35">
                          <Car className="h-10 w-10" />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full border border-white/12 bg-white/6 px-2.5 py-0.5 text-xs font-medium text-white/80">
                            {VEHICLE_CATEGORY_LABELS[v.category] || v.category}
                          </span>
                        </div>
                        <h3 className="mt-3 text-lg font-semibold text-white">{v.name}</h3>
                        {v.description ? (
                          <p className="mt-1.5 line-clamp-2 text-sm text-white/64">
                            {v.description}
                          </p>
                        ) : null}
                      </div>
                      <div className="mt-5 flex items-center justify-between border-t border-white/8 pt-4">
                        <span className="font-mono text-base font-semibold tabular-nums text-violet-300">
                          {formatIdr(v.priceIdr)}
                        </span>
                        <Link
                          to={`/donation?vehicle=${v.id}`}
                          className="inline-flex items-center gap-1 text-sm font-medium text-white hover:text-violet-300 transition-colors"
                        >
                          <span>Details & Order</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </SpecularCard>
                ))}
              </div>
            ) : (
              <div className="mt-10 rounded-2xl border border-white/10 bg-[#0F0F0F] p-8 text-center">
                <p className="text-sm font-medium text-white">
                  No donation vehicles have been published yet.
                </p>
                <p className="mt-1 text-xs text-white/60">
                  Founders, Developers, and Head Admins can add vehicles from the Donation CMS panel.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* COMMUNITY IDEAS & PLAYER FEEDBACK */}
        <section id="community-ideas" className="py-20">
          <div className="container-wrap">
            <div className="section-heading-reveal flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <span className="font-mono text-xs font-medium text-violet-300">
                  Community Ideas{totalIdeasCount > 0 ? ` · ${totalIdeasCount} submitted` : ''}
                </span>
                <h2 className="mt-2 text-3xl font-semibold leading-tight tracking-[-0.02em] text-white lg:text-[40px] lg:leading-[52px]">
                  Shape the future of Lumora Roleplay
                </h2>
                <p className="mt-3 text-base text-white/68">
                  Have a feature suggestion or quality-of-life improvement? Sign in with Discord to propose ideas, upvote community favorites, and track approved suggestions live on our development pipeline.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 self-start">
                <Link to="/ideas" className="glass-action px-5 py-2.5 text-sm font-medium">
                  <span className="relative z-10 inline-flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-violet-300" />
                    <span>Explore & Submit Ideas</span>
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </Link>
              </div>
            </div>

            {topIdeas.length > 0 ? (
              <div className="mt-10 grid gap-5 md:grid-cols-3">
                {topIdeas.map((idea) => (
                  <SpecularCard key={idea.id} className="flex flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-white/12 bg-white/6 px-2.5 py-0.5 text-[11px] font-medium text-white/80">
                          {IDEA_CATEGORY_LABELS[idea.category] || idea.category}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/35 bg-violet-500/15 px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-violet-200">
                          <ChevronUp className="h-3.5 w-3.5" />
                          {idea.voteCount}
                        </span>
                      </div>

                      <h3 className="mt-3.5 text-base font-semibold text-white">{idea.title}</h3>
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-white/66">
                        {idea.description}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-white/8 pt-3.5 text-xs">
                      <span className="truncate text-white/55">By {idea.authorName}</span>
                      <span className="shrink-0 font-mono text-[11px] text-violet-300">
                        {IDEA_STATUS_LABELS[idea.status] || idea.status}
                      </span>
                    </div>
                  </SpecularCard>
                ))}
              </div>
            ) : (
              <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/10 bg-[#0F0F0F] p-6 sm:flex-row sm:items-center sm:p-7">
                <div>
                  <p className="text-sm font-semibold text-white">
                    No player ideas submitted yet. Be the first citizen to pitch a feature.
                  </p>
                  <p className="mt-1 text-xs text-white/60">
                    Approved ideas link directly to our internal Dev Board so you can follow progress until release.
                  </p>
                </div>
                <Link
                  to="/ideas"
                  className="lumora-liquid-button shrink-0 px-4 py-2 text-xs sm:text-sm"
                >
                  <span className="relative z-10 inline-flex items-center gap-2">
                    <span>Open Ideas Board</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* WORKFLOW 2x2 NUMBERED STEP CARDS */}
        <section id="how-to-join" className="py-20">
          <div className="container-wrap">
            <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
              <div className="section-heading-reveal lg:col-span-5">
                <h2 className="text-3xl font-semibold leading-tight tracking-[-0.02em] text-white lg:text-[40px] lg:leading-[52px]">
                  {workflow?.title}
                </h2>
                <p className="mt-4 text-base leading-relaxed text-white/68">
                  {workflow?.subtitle}
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2 lg:col-span-7">
                {(workflow?.steps || []).map((step) => (
                  <div
                    key={step.number}
                    className="step-card-reveal relative min-h-[176px] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.05] p-6"
                  >
                    <h3 className="relative z-10 text-lg font-semibold text-white">
                      {step.title}
                    </h3>
                    <p className="relative z-10 mt-2 text-sm leading-relaxed text-white/66">
                      {step.description}
                    </p>
                    <span
                      aria-hidden="true"
                      className="workflow-numeral gsap-gpu step-number-gradient pointer-events-none select-none absolute -right-2 -bottom-7 font-bold text-[112px] leading-none"
                    >
                      {step.number}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* BOTTOM CTA + PLANETARY VIOLET HORIZON ARC */}
        <section className="horizon-cta-section relative overflow-hidden py-24 lg:py-32">
          <div
            aria-hidden="true"
            className="horizon-arc-glow gsap-gpu pointer-events-none absolute inset-x-0 bottom-[-220px] mx-auto h-[360px] max-w-[1200px] rounded-[100%] bg-[radial-gradient(ellipse_at_center,rgba(139,92,246,0.38)_0%,rgba(124,58,237,0.14)_45%,rgba(0,0,0,0)_75%)] blur-2xl"
          />
          <div
            aria-hidden="true"
            className="horizon-arc-glow gsap-gpu pointer-events-none absolute inset-x-0 bottom-[-255px] mx-auto h-[320px] max-w-[1160px] rounded-[100%] border-t border-violet-300/35"
          />

          <div className="section-heading-reveal container-wrap relative z-10 text-center">
            <h2 className="mx-auto max-w-[700px] text-3xl font-semibold leading-tight tracking-[-0.02em] text-white lg:text-[42px] lg:leading-[54px]">
              {bottomCta?.title}
            </h2>
            <p className="mx-auto mt-4 max-w-[600px] text-base text-white/74">
              {bottomCta?.subtitle}
            </p>
            <div className="mt-8 flex justify-center">
              <a
                href={bottomCta?.buttonUrl || 'https://discord.gg/lumorarp'}
                target="_blank"
                rel="noreferrer"
                className="lumora-liquid-button px-7 py-3 text-[15px]"
              >
                <span className="relative z-10 inline-flex items-center gap-2">
                  <span>{bottomCta?.buttonLabel || 'Join Official Discord'}</span>
                  <ArrowRight className="h-4 w-4" />
                </span>
              </a>
            </div>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
