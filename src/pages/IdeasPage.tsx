import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ChevronUp,
  Lightbulb,
  LogIn,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { PublicLayout } from '../components/layout/PublicLayout';
import {
  EmptyState,
  GlassButton,
  LiquidButton,
  RoleBadge,
  SpecularCard,
} from '../components/ui/Primitives';
import { PreviewLinkCard } from '../components/dev/PreviewLinkCard';
import { apiRequest } from '../lib/api';
import {
  formatDateTime,
  IDEA_CATEGORY_LABELS,
  IDEA_STATUS_LABELS,
} from '../lib/format';
import { useAuthStore } from '../stores/useAuthStore';
import { usePublicStore } from '../stores/usePublicStore';
import { useToastStore } from '../stores/useToastStore';
import { gsap, useGSAP } from '../lib/gsap';
import { cn } from '../lib/cn';
import type {
  PlayerIdeaCategory,
  PlayerIdeaItem,
  PlayerIdeasResponse,
  PlayerIdeaStatus,
} from '../types/lumora';

const STATUS_BADGE_CLS: Record<PlayerIdeaStatus, string> = {
  open: 'border-white/15 bg-white/8 text-white/80',
  planned: 'border-sky-400/35 bg-sky-500/15 text-sky-300',
  in_progress: 'border-violet-400/40 bg-violet-500/18 text-violet-200',
  shipped: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
  declined: 'border-rose-400/35 bg-rose-500/12 text-rose-300',
};

const STATUS_FILTERS: Array<{ id: 'all' | PlayerIdeaStatus; label: string }> = [
  { id: 'all', label: 'All Ideas' },
  { id: 'open', label: 'Under Review' },
  { id: 'planned', label: 'Planned' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'declined', label: 'Declined' },
];

const CATEGORY_OPTIONS: Array<{ id: PlayerIdeaCategory; label: string }> = [
  { id: 'economy', label: 'Economy' },
  { id: 'jobs', label: 'Jobs & Careers' },
  { id: 'vehicles', label: 'Vehicles' },
  { id: 'police_ems', label: 'Police / EMS' },
  { id: 'gangs_pvp', label: 'Gangs & PvP' },
  { id: 'ui_qol', label: 'UI & QoL' },
  { id: 'other', label: 'Other' },
];

interface IdeaFormState {
  title: string;
  category: PlayerIdeaCategory;
  description: string;
  reason: string;
  previewUrl: string;
}

const EMPTY_FORM: IdeaFormState = {
  title: '',
  category: 'jobs',
  description: '',
  reason: '',
  previewUrl: '',
};

export function IdeasPage() {
  const navigate = useNavigate();
  const { user, discordOAuthConfigured, devAuthEnabled, fetchConfig } = useAuthStore();
  const { cms, fetchLanding } = usePublicStore();
  const pushToast = useToastStore((s) => s.push);

  const [data, setData] = useState<PlayerIdeasResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | PlayerIdeaStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PlayerIdeaCategory>('all');
  const [sortBy, setSortBy] = useState<'votes' | 'newest'>('votes');
  const [query, setQuery] = useState('');

  const [composerOpen, setComposerOpen] = useState(false);
  const [form, setForm] = useState<IdeaFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [votingId, setVotingId] = useState<number | null>(null);

  const listRef = useRef<HTMLDivElement>(null);

  const loadIdeas = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<PlayerIdeasResponse>('/api/ideas');
      setData(res);
    } catch (err) {
      setError((err as Error).message || 'Failed to load community ideas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!cms) void fetchLanding();
    void fetchConfig();
    void loadIdeas();
  }, [cms, fetchLanding, fetchConfig, loadIdeas]);

  const filteredIdeas = useMemo(() => {
    const list = data?.ideas || [];
    const q = query.trim().toLowerCase();
    const matched = list.filter((idea) => {
      if (statusFilter !== 'all' && idea.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && idea.category !== categoryFilter) return false;
      if (!q) return true;
      return `${idea.title} ${idea.description} ${idea.reason} ${idea.authorName}`
        .toLowerCase()
        .includes(q);
    });

    if (sortBy === 'newest') {
      return [...matched].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    return [...matched].sort((a, b) => {
      if (b.voteCount !== a.voteCount) return b.voteCount - a.voteCount;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [data?.ideas, statusFilter, categoryFilter, sortBy, query]);

  useGSAP(
    () => {
      if (!data || filteredIdeas.length === 0) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.idea-card-reveal', {
          y: 16,
          autoAlpha: 0,
          duration: 0.42,
          stagger: 0.05,
          ease: 'power2.out',
          clearProps: 'transform,opacity,visibility',
        });
      });
      return () => mm.revert();
    },
    { scope: listRef, dependencies: [statusFilter, categoryFilter, sortBy, filteredIdeas.length], revertOnUpdate: true }
  );

  const loginUrl =
    discordOAuthConfigured && !devAuthEnabled
      ? '/api/auth/discord?next=%2Fideas'
      : '/login?next=%2Fideas';

  const handleVote = async (idea: PlayerIdeaItem) => {
    if (!user) {
      pushToast({
        tone: 'info',
        title: 'Sign in with Discord to vote',
        description: 'Only verified Lumora Discord members can upvote community ideas.',
      });
      if (loginUrl.startsWith('/api/')) {
        window.location.href = loginUrl;
      } else {
        navigate(loginUrl);
      }
      return;
    }

    if (votingId === idea.id) return;
    setVotingId(idea.id);

    // Optimistic toggle
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ideas: prev.ideas.map((item) =>
          item.id === idea.id
            ? {
                ...item,
                hasVoted: !item.hasVoted,
                voteCount: Math.max(0, item.voteCount + (item.hasVoted ? -1 : 1)),
              }
            : item
        ),
      };
    });

    try {
      const res = await apiRequest<{ voted: boolean; voteCount: number }>(
        `/api/ideas/${idea.id}/vote`,
        { method: 'POST' }
      );
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          ideas: prev.ideas.map((item) =>
            item.id === idea.id
              ? { ...item, hasVoted: res.voted, voteCount: res.voteCount }
              : item
          ),
        };
      });
    } catch (err) {
      await loadIdeas();
      pushToast({
        tone: 'error',
        title: 'Could not update vote',
        description: (err as Error).message,
      });
    } finally {
      setVotingId(null);
    }
  };

  const handleSubmitIdea = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    try {
      await apiRequest('/api/ideas', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title.trim(),
          category: form.category,
          description: form.description.trim(),
          reason: form.reason.trim(),
          previewUrl: form.previewUrl.trim() || null,
        }),
      });
      pushToast({
        tone: 'success',
        title: 'Idea published to the community board',
        description: 'Other Lumora citizens can now upvote your suggestion.',
      });
      setForm(EMPTY_FORM);
      setComposerOpen(false);
      await loadIdeas();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not submit idea',
        description: (err as Error).message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteIdea = async (idea: PlayerIdeaItem) => {
    if (!window.confirm(`Remove idea "${idea.title}" from the Community Ideas board?`)) return;
    try {
      await apiRequest(`/api/ideas/${idea.id}`, { method: 'DELETE' });
      pushToast({ tone: 'success', title: 'Idea removed' });
      await loadIdeas();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Failed to remove idea',
        description: (err as Error).message,
      });
    }
  };

  const isStaffMod = user?.accessTier === 'superadmin' || user?.accessTier === 'staff';
  const inputCls =
    'mt-1.5 w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none';
  const selectCls =
    'mt-1.5 w-full min-w-0 rounded-xl border border-white/12 bg-[#0B0B0F] px-3.5 py-2.5 text-sm leading-5 text-white focus:border-violet-400/60 focus:outline-none';

  return (
    <PublicLayout>
      <section className="py-14 lg:py-20">
        <div className="container-wrap">
          {/* Header */}
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <span className="font-mono text-xs font-medium text-violet-300">
                Lumora Roleplay · Player Feedback Board
              </span>
              <h1 className="mt-2 text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl lg:text-[44px]">
                Community Ideas
              </h1>
              <p className="mt-3 text-base leading-relaxed text-white/70">
                Propose new city features, vote on suggestions from fellow citizens, and watch approved ideas progress live from Planned to In Progress to Shipped.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {user ? (
                <LiquidButton
                  type="button"
                  onClick={() => setComposerOpen((v) => !v)}
                  className="px-5 py-2.5 text-sm"
                >
                  <Plus className="h-4 w-4" />
                  {composerOpen ? 'Close Composer' : 'Submit an Idea'}
                </LiquidButton>
              ) : loginUrl.startsWith('/api/') ? (
                <a href={loginUrl} className="lumora-liquid-button px-5 py-2.5 text-sm">
                  <span className="relative z-10 inline-flex items-center gap-2">
                    <LogIn className="h-4 w-4" />
                    Sign in with Discord to Submit
                  </span>
                </a>
              ) : (
                <Link to={loginUrl} className="lumora-liquid-button px-5 py-2.5 text-sm">
                  <span className="relative z-10 inline-flex items-center gap-2">
                    <LogIn className="h-4 w-4" />
                    Sign in with Discord to Submit
                  </span>
                </Link>
              )}
            </div>
          </div>

          {/* Inline Idea Submission Composer */}
          {user && composerOpen ? (
            <SpecularCard className="mt-8 p-6 sm:p-7">
              <form onSubmit={handleSubmitIdea} className="space-y-5">
                <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Share a Feature Idea for Lumora Roleplay
                    </h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Posting as {user.globalName || user.username}. Ideas appear immediately for the community to upvote.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setComposerOpen(false)}
                    aria-label="Close idea composer"
                    className="rounded-lg p-1.5 text-white/55 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="idea-title" className="block text-xs font-medium text-white/75">
                      Idea Title
                    </label>
                    <input
                      id="idea-title"
                      type="text"
                      required
                      minLength={4}
                      maxLength={160}
                      value={form.title}
                      onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                      placeholder="Co-op Commercial Trucking Routes with Fuel Stops"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="idea-category"
                      className="block text-xs font-medium text-white/75"
                    >
                      Category
                    </label>
                    <select
                      id="idea-category"
                      value={form.category}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, category: e.target.value as PlayerIdeaCategory }))
                      }
                      className={selectCls}
                    >
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="idea-description"
                    className="block text-xs font-medium text-white/75"
                  >
                    How should it work?
                  </label>
                  <textarea
                    id="idea-description"
                    required
                    minLength={10}
                    rows={3}
                    maxLength={2500}
                    value={form.description}
                    onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Describe the gameplay loop, commands, or experience you envision."
                    className={inputCls}
                  />
                </div>

                <div>
                  <label htmlFor="idea-reason" className="block text-xs font-medium text-violet-200">
                    Reason: Why would this make Lumora better? (Required)
                  </label>
                  <textarea
                    id="idea-reason"
                    required
                    minLength={10}
                    rows={2}
                    maxLength={2000}
                    value={form.reason}
                    onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
                    placeholder="Explain how this improves roleplay interactions, progression, or quality of life."
                    className={cn(inputCls, 'border-violet-400/25')}
                  />
                </div>

                <div>
                  <label
                    htmlFor="idea-preview-url"
                    className="block text-xs font-medium text-white/75"
                  >
                    Reference / Preview Link (Optional)
                  </label>
                  <input
                    id="idea-preview-url"
                    type="url"
                    maxLength={512}
                    value={form.previewUrl}
                    onChange={(e) => setForm((p) => ({ ...p, previewUrl: e.target.value }))}
                    placeholder="YouTube showcase, Cfx.re post, Tebex link, or image URL..."
                    className={inputCls}
                  />
                  {form.previewUrl.trim() ? (
                    <div className="mt-2.5">
                      <PreviewLinkCard url={form.previewUrl} />
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 pt-4">
                  <GlassButton type="button" onClick={() => setComposerOpen(false)}>
                    Cancel
                  </GlassButton>
                  <LiquidButton type="submit" disabled={submitting}>
                    <Send className="h-4 w-4" />
                    {submitting ? 'Publishing...' : 'Publish Idea'}
                  </LiquidButton>
                </div>
              </form>
            </SpecularCard>
          ) : null}

          {/* Filters & Search */}
          <div className="mt-8 space-y-4 border-y border-white/10 py-4">
            <div
              role="group"
              aria-label="Filter ideas by status"
              className="flex flex-wrap items-center gap-2"
            >
              {STATUS_FILTERS.map((st) => {
                const active = statusFilter === st.id;
                const count = data?.counts?.[st.id] ?? 0;
                return (
                  <button
                    key={st.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatusFilter(st.id)}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                      active
                        ? 'border-violet-400/50 bg-violet-600 text-white'
                        : 'border-white/12 bg-[#141414] text-white/70 hover:border-white/25 hover:text-white'
                    )}
                  >
                    <span>{st.label}</span>
                    {data ? (
                      <span className="font-mono text-[11px] tabular-nums opacity-75">{count}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <div>
                  <label htmlFor="ideas-category-filter" className="sr-only">
                    Filter by category
                  </label>
                  <select
                    id="ideas-category-filter"
                    value={categoryFilter}
                    onChange={(e) =>
                      setCategoryFilter(e.target.value as 'all' | PlayerIdeaCategory)
                    }
                    className="rounded-xl border border-white/12 bg-[#141414] px-3 py-2 text-xs leading-4 text-white focus:border-violet-400/60 focus:outline-none"
                  >
                    <option value="all">All Categories</option>
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ideas-sort-select" className="sr-only">
                    Sort ideas
                  </label>
                  <select
                    id="ideas-sort-select"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'votes' | 'newest')}
                    className="rounded-xl border border-white/12 bg-[#141414] px-3 py-2 text-xs leading-4 text-white focus:border-violet-400/60 focus:outline-none"
                  >
                    <option value="votes">Most Upvoted</option>
                    <option value="newest">Newest First</option>
                  </select>
                </div>
              </div>

              <div className="relative w-full sm:w-72">
                <label htmlFor="ideas-search" className="sr-only">
                  Search community ideas
                </label>
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-white/45"
                  aria-hidden="true"
                />
                <input
                  id="ideas-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search ideas before submitting..."
                  className="w-full rounded-full border border-white/12 bg-[#141414] py-2 pr-4 pl-10 text-sm text-white placeholder:text-white/40 focus:border-violet-400/60 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Ideas List */}
          <div ref={listRef} className="mt-8 space-y-4">
            {loading && !data ? (
              <div role="status" aria-label="Loading community ideas" className="space-y-4">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-44 animate-pulse motion-reduce:animate-none rounded-2xl bg-[#141414]"
                  />
                ))}
              </div>
            ) : error ? (
              <div
                role="alert"
                className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-400/25 bg-[#160f13] p-6 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Could not load community ideas
                    </h2>
                    <p className="mt-1 text-xs text-white/70">{error}</p>
                  </div>
                </div>
                <GlassButton
                  type="button"
                  onClick={() => void loadIdeas()}
                  className="px-4 py-2 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try Again
                </GlassButton>
              </div>
            ) : (data?.counts.all ?? 0) === 0 ? (
              <EmptyState
                icon={<Lightbulb className="h-5 w-5" />}
                title="Be the first to share an idea for Lumora"
                description="Sign in with your Lumora Discord account to suggest features, quality-of-life upgrades, or new roleplay activities."
                action={
                  user ? (
                    <LiquidButton
                      type="button"
                      onClick={() => setComposerOpen(true)}
                      className="px-4 py-2 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Submit First Idea
                    </LiquidButton>
                  ) : null
                }
              />
            ) : filteredIdeas.length === 0 ? (
              <EmptyState
                icon={<Search className="h-5 w-5" />}
                title="No ideas matched your filter"
                description="Try clearing your search or switching back to All Ideas."
                action={
                  <GlassButton
                    type="button"
                    onClick={() => {
                      setStatusFilter('all');
                      setCategoryFilter('all');
                      setQuery('');
                    }}
                    className="px-4 py-2 text-xs"
                  >
                    Reset Filters
                  </GlassButton>
                }
              />
            ) : (
              filteredIdeas.map((idea) => {
                const isOwnRemovable =
                  user?.discordId === idea.authorDiscordId &&
                  idea.status === 'open' &&
                  !idea.linkedTaskId;
                const canDelete = isStaffMod || isOwnRemovable;

                return (
                  <SpecularCard key={idea.id} className="idea-card-reveal p-5 sm:p-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      {/* Upvote Button Column */}
                      <button
                        type="button"
                        disabled={votingId === idea.id}
                        onClick={() => void handleVote(idea)}
                        aria-pressed={idea.hasVoted}
                        aria-label={`${idea.hasVoted ? 'Remove upvote from' : 'Upvote'} ${idea.title} (${idea.voteCount} votes)`}
                        className={cn(
                          'flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 transition-colors sm:w-16 sm:flex-col sm:gap-0.5 sm:px-2 sm:py-3',
                          idea.hasVoted
                            ? 'border-violet-400/55 bg-violet-600/25 text-violet-100'
                            : 'border-white/12 bg-[#0B0B0F] text-white/75 hover:border-violet-400/40 hover:text-white'
                        )}
                      >
                        <ChevronUp
                          className={cn(
                            'h-4 w-4',
                            idea.hasVoted ? 'text-violet-300' : 'text-white/60'
                          )}
                        />
                        <span className="font-mono text-sm font-bold tabular-nums">
                          {idea.voteCount}
                        </span>
                      </button>

                      {/* Main Content */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                'inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                                STATUS_BADGE_CLS[idea.status]
                              )}
                            >
                              {IDEA_STATUS_LABELS[idea.status] || idea.status}
                            </span>
                            <span className="rounded-full border border-white/12 bg-white/5 px-2.5 py-0.5 text-[11px] text-white/75">
                              {IDEA_CATEGORY_LABELS[idea.category] || idea.category}
                            </span>
                          </div>

                          {canDelete ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteIdea(idea)}
                              aria-label={`Delete idea ${idea.title}`}
                              className="inline-flex self-start cursor-pointer items-center gap-1 rounded-lg border border-rose-400/25 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Remove</span>
                            </button>
                          ) : null}
                        </div>

                        <h2 className="mt-2.5 text-lg font-semibold text-white">{idea.title}</h2>

                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-white/80">
                          {idea.description}
                        </p>

                        <div className="mt-3.5 rounded-xl border border-violet-400/20 bg-violet-500/[0.06] p-3.5">
                          <p className="text-xs font-semibold text-violet-200">
                            Why It Helps Lumora
                          </p>
                          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-white/85">
                            {idea.reason}
                          </p>
                        </div>

                        {idea.previewUrl ? (
                          <div className="mt-3.5 max-w-xl">
                            <PreviewLinkCard url={idea.previewUrl} />
                          </div>
                        ) : null}

                        {idea.staffResponse ? (
                          <div className="mt-3.5 rounded-xl border border-white/12 bg-[#0B0B0F] p-3.5">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                              <MessageSquareText className="h-3.5 w-3.5 text-violet-300" />
                              <span>
                                Team Response{idea.reviewedBy ? ` · ${idea.reviewedBy}` : ''}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-white/75">
                              {idea.staffResponse}
                            </p>
                          </div>
                        ) : null}

                        <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-white/8 pt-3 text-xs text-white/55">
                          {idea.authorAvatar ? (
                            <img
                              src={idea.authorAvatar}
                              alt={idea.authorName}
                              className="h-5 w-5 rounded-full object-cover"
                            />
                          ) : null}
                          <span className="font-medium text-white/80">{idea.authorName}</span>
                          {idea.authorRole !== 'member' ? (
                            <RoleBadge role={idea.authorRole} />
                          ) : null}
                          <span className="font-mono text-[11px] text-white/45">
                            {formatDateTime(idea.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </SpecularCard>
                );
              })
            )}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
