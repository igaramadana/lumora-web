import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronUp,
  ExternalLink,
  Lightbulb,
  MessageSquareText,
  RefreshCw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { EmptyState, GlassButton, LiquidButton, RoleBadge, SpecularCard } from '../ui/Primitives';
import { PreviewLinkCard } from './PreviewLinkCard';
import { DEV_STATUS_META } from './TaskDetailDrawer';
import { apiRequest } from '../../lib/api';
import { formatDateTime, IDEA_CATEGORY_LABELS, IDEA_STATUS_LABELS } from '../../lib/format';
import { useToastStore } from '../../stores/useToastStore';
import { cn } from '../../lib/cn';
import type { PlayerIdeaItem, PlayerIdeasResponse, PlayerIdeaStatus } from '../../types/lumora';

const STATUS_BADGE_CLS: Record<PlayerIdeaStatus, string> = {
  open: 'border-white/15 bg-white/8 text-white/80',
  planned: 'border-sky-400/35 bg-sky-500/15 text-sky-300',
  in_progress: 'border-violet-400/40 bg-violet-500/18 text-violet-200',
  shipped: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
  declined: 'border-rose-400/35 bg-rose-500/12 text-rose-300',
};

export function PlayerIdeasTab({
  canEditBoard,
  onOpenLinkedTask,
  onWorkspaceChanged,
}: {
  canEditBoard: boolean;
  onOpenLinkedTask: (taskId: number) => void;
  onWorkspaceChanged: () => Promise<void>;
}) {
  const pushToast = useToastStore((s) => s.push);

  const [data, setData] = useState<PlayerIdeasResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | PlayerIdeaStatus>('all');

  // Inline promote / decline panel state (Developer & Founder)
  const [activeReviewId, setActiveReviewId] = useState<number | null>(null);
  const [reviewAction, setReviewAction] = useState<'promote' | 'decline'>('promote');
  const [initialBoardStatus, setInitialBoardStatus] = useState<'backlog' | 'todo' | 'in_progress'>(
    'todo'
  );
  const [targetVersion, setTargetVersion] = useState('');
  const [staffResponse, setStaffResponse] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadIdeas = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<PlayerIdeasResponse>('/api/ideas');
      setData(res);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Failed to load player ideas',
        description: (err as Error).message,
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadIdeas();
  }, [loadIdeas]);

  const filteredIdeas = useMemo(() => {
    const list = data?.ideas || [];
    if (statusFilter === 'all') return list;
    return list.filter((i) => i.status === statusFilter);
  }, [data?.ideas, statusFilter]);

  const openReview = (idea: PlayerIdeaItem, action: 'promote' | 'decline') => {
    setActiveReviewId(idea.id);
    setReviewAction(action);
    setInitialBoardStatus('todo');
    setTargetVersion('');
    setStaffResponse(idea.staffResponse || '');
  };

  const handleSubmitReview = async (ideaId: number) => {
    setSubmitting(true);
    try {
      if (reviewAction === 'promote') {
        await apiRequest(`/api/ideas/${ideaId}/review`, {
          method: 'POST',
          body: JSON.stringify({
            action: 'promote',
            initialBoardStatus,
            targetVersion: targetVersion.trim() || null,
            staffResponse: staffResponse.trim(),
          }),
        });
        pushToast({
          tone: 'success',
          title: 'Player idea promoted to Dev Board',
          description: 'Public status on /ideas now syncs automatically with this Dev Board task.',
        });
      } else {
        await apiRequest(`/api/ideas/${ideaId}/review`, {
          method: 'POST',
          body: JSON.stringify({
            action: 'status',
            status: 'declined',
            staffResponse: staffResponse.trim(),
          }),
        });
        pushToast({ tone: 'info', title: 'Idea marked as Declined' });
      }
      setActiveReviewId(null);
      await Promise.all([loadIdeas(), onWorkspaceChanged()]);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Action failed',
        description: (err as Error).message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (idea: PlayerIdeaItem) => {
    if (!window.confirm(`Remove player idea "${idea.title}" from the public board?`)) return;
    try {
      await apiRequest(`/api/ideas/${idea.id}`, { method: 'DELETE' });
      pushToast({ tone: 'success', title: 'Player idea removed' });
      await loadIdeas();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not remove idea',
        description: (err as Error).message,
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: 'All Ideas' },
              { id: 'open', label: 'Under Review' },
              { id: 'planned', label: 'Planned' },
              { id: 'in_progress', label: 'In Progress' },
              { id: 'shipped', label: 'Shipped' },
              { id: 'declined', label: 'Declined' },
            ] as const
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              aria-pressed={statusFilter === st.id}
              onClick={() => setStatusFilter(st.id)}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                statusFilter === st.id
                  ? 'border-violet-400/50 bg-violet-500/20 text-white'
                  : 'border-white/12 bg-[#141414] text-white/65 hover:text-white'
              )}
            >
              <span>{st.label}</span>
              {data ? (
                <span className="font-mono text-[11px] opacity-75">{data.counts[st.id]}</span>
              ) : null}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void loadIdeas()}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-white/70 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          <a
            href="/ideas"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-violet-200"
          >
            <span>Open Public /ideas</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {loading && !data ? (
        <div
          role="status"
          aria-label="Loading player ideas"
          className="h-48 animate-pulse motion-reduce:animate-none rounded-2xl bg-[#141414]"
        />
      ) : filteredIdeas.length === 0 ? (
        <EmptyState
          icon={<Lightbulb className="h-5 w-5" />}
          title="No player ideas in this category"
          description="Suggestions submitted by Lumora citizens on /ideas appear here sorted by community upvotes."
        />
      ) : (
        <div className="space-y-4">
          {filteredIdeas.map((idea) => {
            const isReviewing = activeReviewId === idea.id;

            return (
              <SpecularCard key={idea.id} className="p-5 sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/35 bg-violet-500/15 px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-violet-200">
                        <ChevronUp className="h-3.5 w-3.5" />
                        {idea.voteCount} {idea.voteCount === 1 ? 'vote' : 'votes'}
                      </span>
                      <span
                        className={cn(
                          'inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                          STATUS_BADGE_CLS[idea.status]
                        )}
                      >
                        {IDEA_STATUS_LABELS[idea.status] || idea.status}
                      </span>
                      <span className="rounded-full border border-white/12 bg-white/5 px-2.5 py-0.5 text-[11px] text-white/75">
                        {IDEA_CATEGORY_LABELS[idea.category] || idea.category}
                      </span>
                    </div>

                    <h3 className="mt-2.5 text-base font-semibold text-white sm:text-lg">
                      {idea.title}
                    </h3>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-white/55">
                      <span>Suggested by {idea.authorName}</span>
                      <RoleBadge role={idea.authorRole} />
                      <span className="font-mono text-[11px]">
                        {formatDateTime(idea.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {idea.linkedTaskId && idea.linkedTaskStatus ? (
                      <button
                        type="button"
                        onClick={() => onOpenLinkedTask(idea.linkedTaskId!)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-500/25"
                      >
                        <span>Board: {DEV_STATUS_META[idea.linkedTaskStatus].label}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => void handleDelete(idea)}
                      aria-label={`Remove player idea ${idea.title}`}
                      className="inline-flex cursor-pointer items-center rounded-lg border border-rose-400/25 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-white/80">
                  {idea.description}
                </p>

                <div className="mt-3.5 rounded-xl border border-violet-400/20 bg-violet-500/[0.06] p-3.5">
                  <p className="text-xs font-semibold text-violet-200">Player Reason</p>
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
                  <div className="mt-3.5 rounded-xl border border-white/10 bg-[#0B0B0F] p-3 text-xs text-white/75">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                      <MessageSquareText className="h-3.5 w-3.5 text-violet-300" />
                      Public Team Response{idea.reviewedBy ? ` (${idea.reviewedBy})` : ''}:
                    </span>
                    <p className="mt-1 whitespace-pre-line">{idea.staffResponse}</p>
                  </div>
                ) : null}

                {canEditBoard && !idea.linkedTaskId ? (
                  <div className="mt-4 border-t border-white/10 pt-4">
                    {isReviewing ? (
                      <div className="space-y-3 rounded-xl border border-white/12 bg-[#0B0B0F] p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-white">
                            {reviewAction === 'promote'
                              ? 'Promote Player Idea to Dev Board'
                              : 'Decline Player Idea'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveReviewId(null)}
                            aria-label="Cancel review"
                            className="rounded p-1 text-white/50 hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {reviewAction === 'promote' ? (
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor={`idea-col-${idea.id}`}
                                className="block text-[11px] font-medium text-white/70"
                              >
                                Initial Dev Board Column
                              </label>
                              <select
                                id={`idea-col-${idea.id}`}
                                aria-label="Initial Dev Board Column"
                                value={initialBoardStatus}
                                onChange={(e) =>
                                  setInitialBoardStatus(
                                    e.target.value as 'backlog' | 'todo' | 'in_progress'
                                  )
                                }
                                className="mt-1 w-full rounded-lg border border-white/12 bg-[#141414] px-3 py-2 text-xs leading-4 text-white"
                              >
                                <option value="backlog">Backlog</option>
                                <option value="todo">To Do</option>
                                <option value="in_progress">In Progress</option>
                              </select>
                            </div>
                            <div>
                              <label
                                htmlFor={`idea-ver-${idea.id}`}
                                className="block text-[11px] font-medium text-white/70"
                              >
                                Target Version (Optional)
                              </label>
                              <input
                                id={`idea-ver-${idea.id}`}
                                aria-label="Target version"
                                type="text"
                                maxLength={32}
                                value={targetVersion}
                                onChange={(e) => setTargetVersion(e.target.value)}
                                placeholder="v2.5.0"
                                className="mt-1 h-9 w-full rounded-lg border border-white/12 bg-[#141414] px-3 font-mono text-xs text-white placeholder:text-white/35"
                              />
                            </div>
                          </div>
                        ) : null}

                        <div>
                          <label
                            htmlFor={`idea-resp-${idea.id}`}
                            className="block text-[11px] font-medium text-white/70"
                          >
                            Public Team Response (Shown on /ideas)
                          </label>
                          <textarea
                            id={`idea-resp-${idea.id}`}
                            aria-label="Public team response"
                            rows={2}
                            value={staffResponse}
                            onChange={(e) => setStaffResponse(e.target.value)}
                            placeholder={
                              reviewAction === 'promote'
                                ? 'Thanks for the suggestion! Added to our upcoming update roadmap.'
                                : 'Explain briefly why this idea is not planned right now.'
                            }
                            className="mt-1 w-full rounded-lg border border-white/12 bg-[#141414] px-3 py-2 text-xs text-white placeholder:text-white/35"
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <GlassButton
                            type="button"
                            onClick={() => setActiveReviewId(null)}
                            className="px-3 py-1.5 text-xs"
                          >
                            Cancel
                          </GlassButton>
                          <LiquidButton
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleSubmitReview(idea.id)}
                            className="px-3.5 py-1.5 text-xs"
                          >
                            {submitting
                              ? 'Saving...'
                              : reviewAction === 'promote'
                                ? 'Approve & Create Task'
                                : 'Confirm Decline'}
                          </LiquidButton>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openReview(idea, 'promote')}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Approve & Promote to Dev Board</span>
                        </button>
                        {idea.status !== 'declined' ? (
                          <button
                            type="button"
                            onClick={() => openReview(idea, 'decline')}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Decline</span>
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>
                ) : null}
              </SpecularCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
