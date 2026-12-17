import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Award, Crosshair, Fish, Flame, Medal, Search, Trophy } from 'lucide-react';
import { PublicLayout } from '../components/layout/PublicLayout';
import { EmptyState, SpecularCard } from '../components/ui/Primitives';
import { usePublicStore } from '../stores/usePublicStore';
import { gsap, useGSAP } from '../lib/gsap';
import { cn } from '../lib/cn';

type LeaderboardTab = 'pvp' | 'fishing';

function rankAccent(rank: number) {
  if (rank === 1) {
    return {
      badge: 'border-violet-400/50 bg-violet-500/22 text-violet-200',
      ring: 'border-violet-400/35',
      label: '#1 Champion',
    };
  }
  if (rank === 2) {
    return {
      badge: 'border-slate-300/40 bg-slate-300/15 text-slate-200',
      ring: 'border-white/18',
      label: '#2 Runner-Up',
    };
  }
  return {
    badge: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
    ring: 'border-amber-400/20',
    label: '#3 Podium',
  };
}

export function LeaderboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { leaderboards, loadingLeaderboards, fetchLeaderboards, fetchLanding, cms } =
    usePublicStore();
  const initialTab: LeaderboardTab = searchParams.get('tab') === 'fishing' ? 'fishing' : 'pvp';
  const [activeTab, setActiveTab] = useState<LeaderboardTab>(initialTab);
  const [query, setQuery] = useState('');
  const boardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!cms) void fetchLanding();
    void fetchLeaderboards();
  }, [cms, fetchLanding, fetchLeaderboards]);

  const handleTabChange = (next: LeaderboardTab) => {
    setActiveTab(next);
    setQuery('');
    setSearchParams({ tab: next }, { replace: true });
  };

  useGSAP(
    () => {
      if (!leaderboards) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.lb-reveal', {
          y: 18,
          autoAlpha: 0,
          duration: 0.48,
          stagger: 0.05,
          ease: 'power2.out',
          clearProps: 'transform,opacity,visibility',
        });
      });
      return () => mm.revert();
    },
    { scope: boardRef, dependencies: [activeTab, Boolean(leaderboards)], revertOnUpdate: true }
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredPvp = useMemo(() => {
    const list = leaderboards?.pvp || [];
    if (!normalizedQuery) return list;
    return list.filter((p) =>
      `${p.name} ${p.gang || ''}`.toLowerCase().includes(normalizedQuery)
    );
  }, [leaderboards?.pvp, normalizedQuery]);

  const filteredFishing = useMemo(() => {
    const list = leaderboards?.fishing || [];
    if (!normalizedQuery) return list;
    return list.filter((a) => a.playerName.toLowerCase().includes(normalizedQuery));
  }, [leaderboards?.fishing, normalizedQuery]);

  const pvpTop3 = normalizedQuery ? [] : filteredPvp.slice(0, 3);
  const pvpTableRows = normalizedQuery ? filteredPvp : filteredPvp.slice(3);
  const fishingTop3 = normalizedQuery ? [] : filteredFishing.slice(0, 3);
  const fishingTableRows = normalizedQuery ? filteredFishing : filteredFishing.slice(3);
  const fishingRecords = leaderboards?.fishingRecords || [];

  return (
    <PublicLayout>
      <section className="py-14 lg:py-20">
        <div className="container-wrap">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <span className="font-mono text-xs font-medium text-violet-300">
                Lumora Roleplay · Live City Standings
              </span>
              <h1 className="mt-2 text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl lg:text-[44px]">
                City Leaderboards
              </h1>
              <p className="mt-3 text-base text-white/70">
                Top 25 standings synced directly from Lumora Roleplay for PvP Arena combat and Fishing Masters. Only in-character names and skill stats are shown.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div
                role="tablist"
                aria-label="Leaderboard categories"
                className="inline-flex self-start rounded-full border border-white/12 bg-[#141414] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'pvp'}
                  onClick={() => handleTabChange('pvp')}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:text-sm',
                    activeTab === 'pvp'
                      ? 'bg-violet-600 text-white'
                      : 'text-white/65 hover:text-white'
                  )}
                >
                  <Crosshair className="h-4 w-4" />
                  <span>PvP Arena</span>
                  {leaderboards ? (
                    <span className="font-mono text-[11px] opacity-80">
                      ({leaderboards.totals.pvpPlayers})
                    </span>
                  ) : null}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'fishing'}
                  onClick={() => handleTabChange('fishing')}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:text-sm',
                    activeTab === 'fishing'
                      ? 'bg-violet-600 text-white'
                      : 'text-white/65 hover:text-white'
                  )}
                >
                  <Fish className="h-4 w-4" />
                  <span>Fishing Masters</span>
                  {leaderboards ? (
                    <span className="font-mono text-[11px] opacity-80">
                      ({leaderboards.totals.fishingPlayers})
                    </span>
                  ) : null}
                </button>
              </div>
            </div>
          </div>

          {/* Search bar */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-white/45" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  activeTab === 'pvp' ? 'Search fighter or crew...' : 'Search angler name...'
                }
                aria-label="Search leaderboard"
                className="w-full rounded-full border border-white/12 bg-[#141414] py-2 pr-4 pl-10 text-sm text-white placeholder:text-white/40 focus:border-violet-400/60 focus:outline-none"
              />
            </div>

            {leaderboards ? (
              <p className="font-mono text-xs text-white/50">
                Showing Top {activeTab === 'pvp' ? filteredPvp.length : filteredFishing.length}{' '}
                {activeTab === 'pvp' ? 'fighters' : 'anglers'}
              </p>
            ) : null}
          </div>

          <div ref={boardRef} className="mt-8 space-y-6">
            {loadingLeaderboards && !leaderboards ? (
              <div
                role="status"
                aria-label="Loading leaderboards"
                className="grid gap-5 md:grid-cols-3"
              >
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-48 animate-pulse motion-reduce:animate-none rounded-2xl bg-[#141414]"
                  />
                ))}
              </div>
            ) : activeTab === 'pvp' ? (
              filteredPvp.length === 0 ? (
                <EmptyState
                  icon={<Crosshair className="h-5 w-5" />}
                  title="No fighters matched your search"
                  description="Try clearing the search query or switch to the Fishing Masters tab."
                />
              ) : (
                <>
                  {pvpTop3.length > 0 ? (
                    <div className="grid gap-5 md:grid-cols-3">
                      {pvpTop3.map((player) => {
                        const accent = rankAccent(player.rank);
                        return (
                          <SpecularCard
                            key={`${player.rank}-${player.name}`}
                            className={cn('lb-reveal p-6 border', accent.ring)}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold',
                                  accent.badge
                                )}
                              >
                                {player.rank === 1 ? (
                                  <Trophy className="h-3.5 w-3.5" />
                                ) : (
                                  <Medal className="h-3.5 w-3.5" />
                                )}
                                {accent.label}
                              </span>
                              <span className="font-mono text-xs text-white/55">
                                Best Streak: {player.bestStreak}
                              </span>
                            </div>

                            <div className="mt-4">
                              <h2 className="truncate text-lg font-semibold text-white">
                                {player.name}
                              </h2>
                              <p className="mt-0.5 text-xs text-white/55">
                                {player.gang ? `Crew: ${player.gang}` : 'Independent Fighter'}
                              </p>
                            </div>

                            <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-white/8 bg-[#0B0B0F] p-3 text-center">
                              <div>
                                <p className="text-[11px] text-white/50">Rating</p>
                                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-violet-300">
                                  {player.rating}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] text-white/50">Kills</p>
                                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-white">
                                  {player.kills}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] text-white/50">K/D</p>
                                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-300">
                                  {player.kdRatio.toFixed(2)}
                                </p>
                              </div>
                            </div>

                            <div className="mt-3 flex items-center justify-between text-xs text-white/60">
                              <span className="font-mono tabular-nums">
                                {player.wins}W / {player.losses}L ({player.winRate}%)
                              </span>
                              <span className="font-mono tabular-nums">{player.headshots} HS</span>
                            </div>
                          </SpecularCard>
                        );
                      })}
                    </div>
                  ) : null}

                  {pvpTableRows.length > 0 ? (
                    <SpecularCard className="lb-reveal p-5">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-white/10 text-white/55">
                              <th className="py-2.5 pr-4 font-medium">Rank</th>
                              <th className="py-2.5 pr-4 font-medium">Fighter</th>
                              <th className="py-2.5 pr-4 font-medium">Rating</th>
                              <th className="py-2.5 pr-4 font-medium">Kills / Deaths</th>
                              <th className="py-2.5 pr-4 font-medium">K/D Ratio</th>
                              <th className="py-2.5 pr-4 font-medium">Win Rate</th>
                              <th className="py-2.5 pr-4 font-medium">Headshots</th>
                              <th className="py-2.5 font-medium text-right">Best Streak</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/8">
                            {pvpTableRows.map((p) => (
                              <tr
                                key={`${p.rank}-${p.name}`}
                                className="text-white/85 hover:bg-white/[0.02]"
                              >
                                <td className="py-3 pr-4 font-mono font-semibold text-white/60">
                                  #{p.rank}
                                </td>
                                <td className="py-3 pr-4">
                                  <span className="font-semibold text-white">{p.name}</span>
                                  {p.gang ? (
                                    <span className="ml-2 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-white/60">
                                      {p.gang}
                                    </span>
                                  ) : null}
                                </td>
                                <td className="py-3 pr-4 font-mono font-semibold tabular-nums text-violet-300">
                                  {p.rating}
                                </td>
                                <td className="py-3 pr-4 font-mono tabular-nums">
                                  {p.kills} / {p.deaths}
                                </td>
                                <td className="py-3 pr-4 font-mono tabular-nums text-emerald-300">
                                  {p.kdRatio.toFixed(2)}
                                </td>
                                <td className="py-3 pr-4 font-mono tabular-nums">
                                  {p.winRate}% ({p.wins}W-{p.losses}L)
                                </td>
                                <td className="py-3 pr-4 font-mono tabular-nums text-white/70">
                                  {p.headshots}
                                </td>
                                <td className="py-3 text-right font-mono tabular-nums text-amber-300">
                                  <span className="inline-flex items-center gap-1">
                                    <Flame className="h-3 w-3" />
                                    {p.bestStreak}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </SpecularCard>
                  ) : null}
                </>
              )
            ) : filteredFishing.length === 0 ? (
              <EmptyState
                icon={<Fish className="h-5 w-5" />}
                title="No anglers matched your search"
                description="Try clearing the search query or switch to the PvP Arena tab."
              />
            ) : (
              <>
                {fishingTop3.length > 0 ? (
                  <div className="grid gap-5 md:grid-cols-3">
                    {fishingTop3.map((angler) => {
                      const accent = rankAccent(angler.rank);
                      return (
                        <SpecularCard
                          key={`${angler.rank}-${angler.playerName}`}
                          className={cn('lb-reveal p-6 border', accent.ring)}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold',
                                accent.badge
                              )}
                            >
                              {angler.rank === 1 ? (
                                <Trophy className="h-3.5 w-3.5" />
                              ) : (
                                <Award className="h-3.5 w-3.5" />
                              )}
                              {accent.label}
                            </span>
                            <span className="font-mono text-xs text-violet-300">
                              Lv. {angler.level}
                            </span>
                          </div>

                          <div className="mt-4">
                            <h2 className="truncate text-lg font-semibold text-white">
                              {angler.playerName}
                            </h2>
                            <p className="mt-0.5 font-mono text-xs text-white/55 tabular-nums">
                              {angler.xp.toLocaleString('en-US')} XP
                            </p>
                          </div>

                          <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-white/8 bg-[#0B0B0F] p-3 text-center">
                            <div>
                              <p className="text-[11px] text-white/50">Catches</p>
                              <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-white">
                                {angler.totalCatches.toLocaleString('en-US')}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-white/50">Weight</p>
                              <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-violet-300">
                                {angler.totalWeightKg}kg
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-white/50">Fishdex</p>
                              <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-300">
                                {angler.speciesCaught}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between text-xs text-white/60">
                            <span>Species World Records</span>
                            <span className="font-mono font-semibold text-amber-300 tabular-nums">
                              {angler.recordsHeld} records
                            </span>
                          </div>
                        </SpecularCard>
                      );
                    })}
                  </div>
                ) : null}

                {fishingTableRows.length > 0 ? (
                  <SpecularCard className="lb-reveal p-5">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/10 text-white/55">
                            <th className="py-2.5 pr-4 font-medium">Rank</th>
                            <th className="py-2.5 pr-4 font-medium">Angler</th>
                            <th className="py-2.5 pr-4 font-medium">Level</th>
                            <th className="py-2.5 pr-4 font-medium">XP</th>
                            <th className="py-2.5 pr-4 font-medium">Total Catches</th>
                            <th className="py-2.5 pr-4 font-medium">Total Weight</th>
                            <th className="py-2.5 pr-4 font-medium">Fishdex</th>
                            <th className="py-2.5 font-medium text-right">Records Held</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/8">
                          {fishingTableRows.map((a) => (
                            <tr
                              key={`${a.rank}-${a.playerName}`}
                              className="text-white/85 hover:bg-white/[0.02]"
                            >
                              <td className="py-3 pr-4 font-mono font-semibold text-white/60">
                                #{a.rank}
                              </td>
                              <td className="py-3 pr-4 font-semibold text-white">{a.playerName}</td>
                              <td className="py-3 pr-4 font-mono font-semibold text-violet-300">
                                Lv. {a.level}
                              </td>
                              <td className="py-3 pr-4 font-mono tabular-nums text-white/75">
                                {a.xp.toLocaleString('en-US')}
                              </td>
                              <td className="py-3 pr-4 font-mono tabular-nums">
                                {a.totalCatches.toLocaleString('en-US')}
                              </td>
                              <td className="py-3 pr-4 font-mono tabular-nums">
                                {a.totalWeightKg} kg
                              </td>
                              <td className="py-3 pr-4 font-mono tabular-nums text-emerald-300">
                                {a.speciesCaught} species
                              </td>
                              <td className="py-3 text-right font-mono tabular-nums text-amber-300">
                                {a.recordsHeld}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </SpecularCard>
                ) : null}

                {fishingRecords.length > 0 && !normalizedQuery ? (
                  <div className="lb-reveal pt-2">
                    <h2 className="mb-3 font-mono text-xs font-medium text-white/60">
                      Heaviest Catch Trophy Records ({leaderboards?.totals.speciesRecords ?? 0} species tracked)
                    </h2>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      {fishingRecords.map((rec) => (
                        <div
                          key={rec.fishKey}
                          className="rounded-2xl border border-white/10 bg-[#0F0F0F] p-4"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-violet-300">{rec.zone}</span>
                            <span className="font-mono font-semibold tabular-nums text-amber-300">
                              {rec.weightKg} kg
                            </span>
                          </div>
                          <p className="mt-2 text-sm font-semibold text-white">{rec.fishName}</p>
                          <p className="mt-0.5 text-xs text-white/60">Caught by {rec.playerName}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
