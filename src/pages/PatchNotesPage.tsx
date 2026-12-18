import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Link2,
  Minus,
  Newspaper,
  Plus,
  RefreshCw,
  Search,
  Wrench,
} from 'lucide-react';
import { PublicLayout } from '../components/layout/PublicLayout';
import { EmptyState, GlassButton, SpecularCard } from '../components/ui/Primitives';
import { usePublicStore } from '../stores/usePublicStore';
import { useToastStore } from '../stores/useToastStore';
import { formatDateTime, PATCH_CATEGORY_LABELS } from '../lib/format';
import { gsap, useGSAP } from '../lib/gsap';
import { cn } from '../lib/cn';
import type { PatchNoteCategory, PatchNoteItem } from '../types/lumora';

const CATEGORY_FILTERS: Array<{ id: 'all' | PatchNoteCategory; label: string }> = [
  { id: 'all', label: 'All Updates' },
  { id: 'major', label: 'Major Update' },
  { id: 'feature', label: 'New Feature' },
  { id: 'fix', label: 'Bug Fix' },
  { id: 'balance', label: 'Economy & Balance' },
  { id: 'maintenance', label: 'Maintenance' },
];

const CATEGORY_BADGE_CLS: Record<PatchNoteCategory, string> = {
  major: 'border-violet-400/40 bg-violet-500/18 text-violet-200',
  feature: 'border-indigo-400/35 bg-indigo-500/15 text-indigo-200',
  fix: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
  balance: 'border-amber-400/35 bg-amber-500/15 text-amber-300',
  maintenance: 'border-sky-400/35 bg-sky-500/15 text-sky-300',
};

const CHANGE_GROUPS: Array<{
  key: keyof PatchNoteItem['sections'];
  label: string;
  accent: string;
  icon: typeof Plus;
}> = [
  { key: 'added', label: 'Added', accent: 'text-emerald-300', icon: Plus },
  { key: 'improved', label: 'Improved & Changed', accent: 'text-violet-300', icon: Wrench },
  { key: 'fixed', label: 'Bug Fixes', accent: 'text-sky-300', icon: Check },
  { key: 'removed', label: 'Removed', accent: 'text-rose-300', icon: Minus },
];

export function PatchNotesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const highlightedSlug = searchParams.get('release') || '';
  const {
    cms,
    fetchLanding,
    patchNotes,
    loadingPatchNotes,
    patchNotesError,
    fetchPatchNotes,
  } = usePublicStore();
  const pushToast = useToastStore((s) => s.push);

  const [category, setCategory] = useState<'all' | PatchNoteCategory>('all');
  const [query, setQuery] = useState('');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!cms) void fetchLanding();
    void fetchPatchNotes();
  }, [cms, fetchLanding, fetchPatchNotes]);

  const notes = useMemo(() => {
    const list = patchNotes?.notes || [];
    const normalized = query.trim().toLowerCase();
    return list.filter((note) => {
      if (category !== 'all' && note.category !== category) return false;
      if (!normalized) return true;
      const haystack = [
        note.version,
        note.title,
        note.summary,
        note.authorName,
        ...note.sections.added,
        ...note.sections.improved,
        ...note.sections.fixed,
        ...note.sections.removed,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalized);
    });
  }, [patchNotes?.notes, category, query]);

  useEffect(() => {
    if (!highlightedSlug || loadingPatchNotes) return;
    const el = document.getElementById(`release-${highlightedSlug}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedSlug, loadingPatchNotes, notes.length]);

  useGSAP(
    () => {
      if (!patchNotes || notes.length === 0) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.pn-reveal', {
          y: 18,
          autoAlpha: 0,
          duration: 0.45,
          stagger: 0.06,
          ease: 'power2.out',
          clearProps: 'transform,opacity,visibility',
        });
      });
      return () => mm.revert();
    },
    { scope: timelineRef, dependencies: [category, notes.length], revertOnUpdate: true }
  );

  const handleCopyLink = async (slug: string) => {
    const url = `${window.location.origin}/patch-notes?release=${encodeURIComponent(slug)}`;
    setSearchParams({ release: slug }, { replace: true });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      pushToast({ tone: 'success', title: 'Release link copied' });
      window.setTimeout(() => {
        setCopiedSlug((prev) => (prev === slug ? null : prev));
      }, 2000);
    } catch {
      pushToast({ tone: 'info', title: 'Release link selected in address bar' });
    }
  };

  const resetFilters = () => {
    setCategory('all');
    setQuery('');
  };

  const totalPublished = patchNotes?.totalPublished ?? 0;

  return (
    <PublicLayout>
      <section className="py-14 lg:py-20">
        <div className="container-wrap">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <span className="font-mono text-xs font-medium text-violet-300">
                Lumora Roleplay · Server Changelog
              </span>
              <h1 className="mt-2 text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl lg:text-[44px]">
                Patch Notes
              </h1>
              <p className="mt-3 text-base leading-relaxed text-white/70">
                Track every city update, feature rollout, balance change, and bug fix published by the Lumora development team and mirrored to our official Discord channel.
              </p>
            </div>

            {patchNotes && totalPublished > 0 ? (
              <div className="flex flex-wrap items-center gap-4 border-t border-white/10 pt-4 text-xs lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
                <div>
                  <span className="block text-white/50">Latest Release</span>
                  <span className="mt-0.5 block font-mono text-sm font-semibold text-violet-300">
                    {patchNotes.latestVersion}
                  </span>
                </div>
                <div className="h-7 w-px bg-white/10" aria-hidden="true" />
                <div>
                  <span className="block text-white/50">Published Updates</span>
                  <span className="mt-0.5 block font-mono text-sm font-semibold tabular-nums text-white">
                    {totalPublished}
                  </span>
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-8 flex flex-col gap-4 border-y border-white/10 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="group"
              aria-label="Filter patch notes by category"
              className="flex flex-wrap items-center gap-2"
            >
              {CATEGORY_FILTERS.map((item) => {
                const count = patchNotes?.categoryCounts?.[item.id] ?? 0;
                const active = category === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCategory(item.id)}
                    aria-pressed={active}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                      active
                        ? 'border-violet-400/50 bg-violet-600 text-white'
                        : 'border-white/12 bg-[#141414] text-white/70 hover:border-white/25 hover:text-white'
                    )}
                  >
                    <span>{item.label}</span>
                    {patchNotes ? (
                      <span className="font-mono text-[11px] tabular-nums opacity-75">
                        {count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-72">
              <label htmlFor="patch-notes-search" className="sr-only">
                Search patch notes
              </label>
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-white/45"
                aria-hidden="true"
              />
              <input
                id="patch-notes-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search version, feature, or fix..."
                className="w-full rounded-full border border-white/12 bg-[#141414] py-2 pr-4 pl-10 text-sm text-white placeholder:text-white/40 focus:border-violet-400/60 focus:outline-none"
              />
            </div>
          </div>

          <div ref={timelineRef} className="mt-10 space-y-8">
            {loadingPatchNotes && !patchNotes ? (
              <div role="status" aria-label="Loading patch notes" className="space-y-6">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-56 animate-pulse motion-reduce:animate-none rounded-2xl bg-[#141414]"
                  />
                ))}
              </div>
            ) : patchNotesError ? (
              <div
                role="alert"
                className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-400/25 bg-[#160f13] p-6 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Could not load server patch notes
                    </h2>
                    <p className="mt-1 text-xs text-white/70">{patchNotesError}</p>
                  </div>
                </div>
                <GlassButton
                  type="button"
                  onClick={() => void fetchPatchNotes()}
                  className="px-4 py-2 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try Again
                </GlassButton>
              </div>
            ) : totalPublished === 0 ? (
              <EmptyState
                icon={<Newspaper className="h-5 w-5" />}
                title="No server updates published yet"
                description="Published changelogs from the Lumora development team will appear here as soon as the first release goes live."
              />
            ) : notes.length === 0 ? (
              <EmptyState
                icon={<Search className="h-5 w-5" />}
                title="No patch notes matched your filter"
                description="Try another search keyword or switch back to All Updates."
                action={
                  <GlassButton type="button" onClick={resetFilters} className="px-4 py-2 text-xs">
                    Reset Filters
                  </GlassButton>
                }
              />
            ) : (
              notes.map((note, idx) => {
                const isHighlighted = highlightedSlug === note.slug;
                const isLatest = idx === 0 && category === 'all' && !query.trim();
                const releaseDate = formatDateTime(note.publishedAt || note.createdAt);

                return (
                  <article
                    key={note.id}
                    id={`release-${note.slug}`}
                    className="pn-reveal grid gap-5 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-8"
                  >
                    {/* Release metadata rail */}
                    <div className="flex flex-row flex-wrap items-center justify-between gap-3 lg:flex-col lg:items-start lg:justify-start lg:pt-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1 font-mono text-xs font-semibold text-violet-200">
                          {note.version}
                        </span>
                        {isLatest ? (
                          <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                            Latest
                          </span>
                        ) : null}
                      </div>

                      <div className="space-y-1 text-xs text-white/55">
                        <time
                          dateTime={note.publishedAt || note.createdAt}
                          className="block font-mono tabular-nums text-white/70"
                        >
                          {releaseDate}
                        </time>
                        <p className="text-white/55">By {note.authorName}</p>
                      </div>

                      {note.discordJumpUrl ? (
                        <a
                          href={note.discordJumpUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 transition-colors hover:text-violet-200"
                        >
                          <span>View in Discord</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : null}
                    </div>

                    {/* Release body card */}
                    <SpecularCard
                      className={cn(
                        'p-6 sm:p-7 transition-colors',
                        isHighlighted && 'ring-1 ring-violet-400/60'
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                              CATEGORY_BADGE_CLS[note.category]
                            )}
                          >
                            {PATCH_CATEGORY_LABELS[note.category] || note.category}
                          </span>
                          <h2 className="mt-2.5 text-xl font-semibold tracking-[-0.01em] text-white sm:text-2xl">
                            {note.title}
                          </h2>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleCopyLink(note.slug)}
                          aria-label={`Copy link to ${note.version} ${note.title}`}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/75 transition-colors hover:border-white/25 hover:text-white"
                        >
                          {copiedSlug === note.slug ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-300" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Link2 className="h-3.5 w-3.5" />
                              <span>Share</span>
                            </>
                          )}
                        </button>
                      </div>

                      {note.bannerUrl ? (
                        <div className="mt-5 overflow-hidden rounded-xl border border-white/10 bg-[#0B0B0F]">
                          <img
                            src={note.bannerUrl}
                            alt={`${note.version} ${note.title} banner`}
                            loading="lazy"
                            className="max-h-72 w-full object-cover"
                          />
                        </div>
                      ) : null}

                      {note.summary ? (
                        <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-white/75">
                          {note.summary}
                        </p>
                      ) : null}

                      <div className="mt-6 space-y-5 border-t border-white/10 pt-5">
                        {CHANGE_GROUPS.map((group) => {
                          const entries = note.sections[group.key];
                          if (!entries || entries.length === 0) return null;
                          const Icon = group.icon;
                          return (
                            <div key={group.key}>
                              <h3
                                className={cn(
                                  'flex items-center gap-2 text-xs font-semibold',
                                  group.accent
                                )}
                              >
                                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{group.label}</span>
                                <span className="font-mono text-[11px] font-normal text-white/45">
                                  ({entries.length})
                                </span>
                              </h3>
                              <ul className="mt-2.5 space-y-2 pl-5">
                                {entries.map((entry, entryIdx) => (
                                  <li
                                    key={`${group.key}-${entryIdx}`}
                                    className="list-disc text-sm leading-relaxed text-white/85 marker:text-white/30"
                                  >
                                    {entry}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          );
                        })}
                      </div>
                    </SpecularCard>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
