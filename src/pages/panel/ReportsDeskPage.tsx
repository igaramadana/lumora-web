import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Bell,
  CheckCircle2,
  Hand,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  StickyNote,
  UserX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { PanelLayout } from '../../components/layout/PanelLayout';
import {
  EmptyState,
  GlassButton,
  LiquidButton,
  SpecularCard,
  StatusBadge,
} from '../../components/ui/Primitives';
import { useReportStore } from '../../stores/useReportStore';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import {
  formatDateTime,
  formatRelativeTime,
  REPORT_CATEGORY_LABELS,
  REPORT_PRIORITY_LABELS,
} from '../../lib/format';
import { cn } from '../../lib/cn';

export function ReportsDeskPage() {
  const {
    reports,
    counts,
    selectedId,
    detail,
    bridgeConnected,
    statusFilter,
    categoryFilter,
    searchQuery,
    loadingList,
    loadingDetail,
    sending,
    setStatusFilter,
    setCategoryFilter,
    setSearchQuery,
    fetchReports,
    selectReport,
    sendReply,
    updateStatus,
    addNote,
    sendPlayerAction,
  } = useReportStore();
  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.push);

  const [replyText, setReplyText] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteScope, setNoteScope] = useState<'report' | 'player'>('report');
  const [inspectorTab, setInspectorTab] = useState<'notes' | 'history' | 'actions'>('notes');
  const [notifyMsg, setNotifyMsg] = useState('');
  const [kickReason, setKickReason] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void fetchReports();
  }, [fetchReports]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [detail?.messages.length]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    void fetchReports();
  };

  const handleReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    try {
      const res = await sendReply(selectedId, replyText.trim());
      setReplyText('');
      pushToast({
        tone: 'success',
        title:
          res.deliveredVia === 'bridge'
            ? 'Reply delivered live in-game'
            : 'Reply saved to database',
        description:
          res.deliveredVia === 'bridge'
            ? 'The player received your message and notification in /report.'
            : 'FiveM bridge is offline; your reply will appear when the player opens /report.',
      });
    } catch (err) {
      pushToast({ tone: 'error', title: 'Failed to send reply', description: (err as Error).message });
    }
  };

  const handleStatusChange = async (next: 'open' | 'claimed' | 'resolved') => {
    if (!selectedId) return;
    try {
      await updateStatus(selectedId, next);
      pushToast({ tone: 'success', title: `Report status updated to ${next}` });
    } catch (err) {
      pushToast({ tone: 'error', title: 'Failed to update status', description: (err as Error).message });
    }
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId || !detail || !noteText.trim()) return;
    try {
      await addNote(selectedId, noteScope, noteText.trim(), detail.report.playerId);
      setNoteText('');
      pushToast({ tone: 'success', title: 'Internal note saved' });
    } catch (err) {
      pushToast({ tone: 'error', title: 'Failed to save note', description: (err as Error).message });
    }
  };

  const handlePlayerAction = async (action: 'notify_player' | 'kick_player') => {
    if (!selectedId || !detail) return;
    const msg = action === 'notify_player' ? notifyMsg.trim() : kickReason.trim();
    if (!msg) return;
    try {
      await sendPlayerAction(selectedId, action, detail.report.playerId, msg);
      if (action === 'notify_player') setNotifyMsg('');
      else setKickReason('');
      pushToast({
        tone: 'success',
        title: action === 'notify_player' ? 'In-game notification sent' : 'Player kicked from server',
      });
    } catch (err) {
      pushToast({ tone: 'error', title: 'Action failed', description: (err as Error).message });
    }
  };

  const priorityBadge = (p: number) => {
    const styles: Record<number, string> = {
      0: 'text-white/55 border-white/10 bg-white/5',
      1: 'text-sky-300 border-sky-400/25 bg-sky-500/10',
      2: 'text-amber-300 border-amber-400/30 bg-amber-500/15',
      3: 'text-rose-300 border-rose-400/35 bg-rose-500/15',
    };
    return (
      <span className={cn('rounded-full border px-2 py-0.5 text-[11px] font-medium', styles[p] || styles[1])}>
        {REPORT_PRIORITY_LABELS[p] || 'Normal'}
      </span>
    );
  };

  return (
    <PanelLayout
      title="Live In-Game Report Desk"
      subtitle="Respond to and manage in-game /report tickets in real time straight from your browser."
      actions={
        <GlassButton type="button" onClick={() => void fetchReports()} className="px-3.5 py-2 text-xs">
          <RefreshCw className={cn('h-3.5 w-3.5', loadingList && 'animate-spin')} />
          Refresh
        </GlassButton>
      }
    >
      <div className="grid gap-5 xl:grid-cols-12">
        {/* Left Queue Rail */}
        <SpecularCard className="flex flex-col xl:col-span-4 xl:h-[calc(100vh-165px)]">
          <div className="border-b border-white/10 p-4 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'open', label: `Open (${counts.open})` },
                  { id: 'claimed', label: `Claimed (${counts.claimed})` },
                  { id: 'resolved', label: `Resolved (${counts.resolved})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={cn(
                    'cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                    statusFilter === tab.id
                      ? 'border-violet-400/40 bg-violet-500/20 text-white'
                      : 'border-white/10 bg-[#0B0B0F] text-white/65 hover:text-white'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/45" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search #ID, player, subject..."
                  aria-label="Search reports"
                  className="w-full rounded-xl border border-white/12 bg-[#0B0B0F] py-2 pr-3 pl-8 text-xs text-white placeholder:text-white/40 focus:border-violet-400/60 focus:outline-none"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="rounded-xl border border-white/12 bg-[#0B0B0F] px-2.5 py-2 text-xs text-white focus:border-violet-400/60 focus:outline-none"
              >
                <option value="all">All</option>
                {Object.entries(REPORT_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </form>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/8">
            {reports.length === 0 ? (
              <div className="p-6 text-center text-xs text-white/55">
                {loadingList ? 'Loading report queue...' : 'No reports found for this filter.'}
              </div>
            ) : (
              reports.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => void selectReport(r.id)}
                  className={cn(
                    'w-full cursor-pointer p-4 text-left transition-colors',
                    selectedId === r.id ? 'bg-violet-500/14' : 'hover:bg-white/[0.04]'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-violet-300">#{r.id}</span>
                    <div className="flex items-center gap-1.5">
                      {priorityBadge(r.priority)}
                      <StatusBadge status={r.status} />
                    </div>
                  </div>
                  <p className="mt-2 line-clamp-1 text-sm font-semibold text-white">{r.subject}</p>
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-white/60">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full',
                          r.playerOnline ? 'bg-emerald-400' : 'bg-white/25'
                        )}
                      />
                      <span className="truncate">{r.playerName}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px]">
                      {formatRelativeTime(r.updatedAt)}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </SpecularCard>

        {/* Right Workspace */}
        <div className="xl:col-span-8 flex flex-col gap-5">
          {!selectedId || !detail ? (
            <EmptyState
              icon={<MessageSquare className="h-5 w-5" />}
              title={loadingDetail ? 'Loading report details...' : 'Select a report from the queue'}
              description="Choose a ticket on the left to read the conversation, inspect attached screenshots, and reply directly to the player in-game."
            />
          ) : (
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Chat Column */}
              <SpecularCard className="flex flex-col lg:col-span-8 lg:h-[calc(100vh-165px)]">
                <div className="border-b border-white/10 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-violet-300">
                          Report #{detail.report.id}
                        </span>
                        <StatusBadge status={detail.report.status} />
                        {priorityBadge(detail.report.priority)}
                        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-white/75">
                          {REPORT_CATEGORY_LABELS[detail.report.category] || detail.report.category}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-base font-semibold text-white">
                        {detail.report.subject}
                      </h2>
                      <p className="mt-0.5 text-xs text-white/60">
                        Player: <strong className="text-white/90">{detail.report.playerName}</strong> ·{' '}
                        <span className="font-mono">{detail.report.playerId}</span>
                        {detail.report.playerOnline
                          ? ` · Online (ID ${detail.report.playerServerId})`
                          : ' · Offline'}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {detail.report.status === 'open' ? (
                        <LiquidButton
                          type="button"
                          disabled={sending}
                          onClick={() => void handleStatusChange('claimed')}
                          className="px-3.5 py-1.5 text-xs"
                        >
                          <Hand className="h-3.5 w-3.5" />
                          Claim
                        </LiquidButton>
                      ) : null}
                      {detail.report.status !== 'resolved' ? (
                        <GlassButton
                          type="button"
                          disabled={sending}
                          onClick={() => void handleStatusChange('resolved')}
                          className="px-3.5 py-1.5 text-xs text-emerald-300"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Resolve
                        </GlassButton>
                      ) : (
                        <GlassButton
                          type="button"
                          disabled={sending}
                          onClick={() => void handleStatusChange('open')}
                          className="px-3.5 py-1.5 text-xs"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reopen
                        </GlassButton>
                      )}
                    </div>
                  </div>

                  {detail.report.description ? (
                    <div className="mt-3 rounded-xl border border-white/8 bg-[#0B0B0F] p-3 text-xs leading-relaxed text-white/80">
                      {detail.report.description}
                    </div>
                  ) : null}
                </div>

                {/* Messages stream */}
                <div className="flex-1 overflow-y-auto space-y-3 p-4">
                  {detail.messages.length === 0 ? (
                    <p className="py-8 text-center text-xs text-white/45">
                      No chat messages in this ticket yet. Send the first reply below.
                    </p>
                  ) : (
                    detail.messages.map((m) => {
                      if (m.senderType === 'system') {
                        return (
                          <div key={m.id} className="text-center">
                            <span className="inline-block rounded-full border border-white/8 bg-white/5 px-3 py-1 text-[11px] text-white/60">
                              {m.message} · {formatRelativeTime(m.createdAt)}
                            </span>
                            {m.imageUrl ? (
                              <a
                                href={m.imageUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-2 block"
                              >
                                <img
                                  src={m.imageUrl}
                                  alt="Attached screenshot"
                                  className="mx-auto max-h-56 rounded-xl border border-white/10"
                                />
                              </a>
                            ) : null}
                          </div>
                        );
                      }

                      const isAdmin = m.senderType === 'admin';
                      return (
                        <div
                          key={m.id}
                          className={cn('flex flex-col', isAdmin ? 'items-end' : 'items-start')}
                        >
                          <div
                            className={cn(
                              'max-w-[82%] rounded-2xl border px-4 py-2.5 text-sm',
                              isAdmin
                                ? 'border-violet-400/25 bg-violet-500/16 text-violet-50'
                                : 'border-white/10 bg-[#0B0B0F] text-white/90'
                            )}
                          >
                            <div className="flex items-center justify-between gap-4 text-[11px]">
                              <span className={cn('font-semibold', isAdmin ? 'text-violet-300' : 'text-white/60')}>
                                {m.senderName}
                              </span>
                              <span className="font-mono text-white/45">
                                {formatDateTime(m.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap leading-relaxed">{m.message}</p>
                            {m.imageUrl ? (
                              <a
                                href={m.imageUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-2 block"
                              >
                                <img
                                  src={m.imageUrl}
                                  alt="Report screenshot"
                                  className="max-h-56 rounded-xl border border-white/10"
                                />
                              </a>
                            ) : null}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Reply composer */}
                <form onSubmit={handleReply} className="border-t border-white/10 p-3.5">
                  <div className="mb-2 flex items-center justify-between text-[11px] text-white/50">
                    <span className="inline-flex items-center gap-1.5">
                      {bridgeConnected ? (
                        <>
                          <Wifi className="h-3 w-3 text-emerald-400" />
                          Replies deliver live to the player in-game /report UI
                        </>
                      ) : (
                        <>
                          <WifiOff className="h-3 w-3 text-amber-400" />
                          Bridge offline, replies are saved directly to MySQL
                        </>
                      )}
                    </span>
                    <span className="font-mono">{replyText.length}/1000</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={1000}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write a reply to the player..."
                      aria-label="Reply message to player"
                      className="flex-1 rounded-xl border border-white/12 bg-[#0B0B0F] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                    />
                    <LiquidButton type="submit" disabled={sending || !replyText.trim()}>
                      <Send className="h-4 w-4" />
                      Send
                    </LiquidButton>
                  </div>
                </form>
              </SpecularCard>

              {/* Right Inspector */}
              <SpecularCard className="flex flex-col lg:col-span-4 lg:h-[calc(100vh-165px)]">
                <div className="flex border-b border-white/10 p-2 gap-1">
                  {(
                    [
                      { id: 'notes', label: 'Notes' },
                      { id: 'history', label: 'History' },
                      { id: 'actions', label: 'In-Game' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setInspectorTab(t.id)}
                      className={cn(
                        'flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-medium transition-colors',
                        inspectorTab === t.id
                          ? 'bg-violet-500/20 text-white'
                          : 'text-white/60 hover:text-white'
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex-1 overflow-y-auto p-4 text-xs">
                  {inspectorTab === 'notes' ? (
                    <div className="space-y-4">
                      <form onSubmit={handleAddNote} className="space-y-2">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setNoteScope('report')}
                            className={cn(
                              'flex-1 cursor-pointer rounded-lg border py-1 text-[11px] font-medium',
                              noteScope === 'report'
                                ? 'border-violet-400/40 bg-violet-500/20 text-white'
                                : 'border-white/10 bg-[#0B0B0F] text-white/60'
                            )}
                          >
                            Ticket Note
                          </button>
                          <button
                            type="button"
                            onClick={() => setNoteScope('player')}
                            className={cn(
                              'flex-1 cursor-pointer rounded-lg border py-1 text-[11px] font-medium',
                              noteScope === 'player'
                                ? 'border-violet-400/40 bg-violet-500/20 text-white'
                                : 'border-white/10 bg-[#0B0B0F] text-white/60'
                            )}
                          >
                            Player Note
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="Add an internal staff note..."
                          aria-label="Internal staff note"
                          className="w-full rounded-xl border border-white/12 bg-[#0B0B0F] p-2.5 text-xs text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                        />
                        <GlassButton type="submit" className="w-full py-2 text-xs">
                          <StickyNote className="h-3.5 w-3.5" />
                          Save Note
                        </GlassButton>
                      </form>

                      <div className="space-y-2">
                        <p className="font-semibold text-white/75">
                          Ticket Notes ({detail.reportNotes.length})
                        </p>
                        {detail.reportNotes.map((n) => (
                          <div
                            key={n.id}
                            className="rounded-xl border border-white/8 bg-[#0B0B0F] p-3"
                          >
                            <p className="text-white/85">{n.note}</p>
                            <p className="mt-1 text-[11px] text-white/45">
                              {n.adminName} · {formatRelativeTime(n.createdAt)}
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2">
                        <p className="font-semibold text-white/75">
                          Player Notes ({detail.playerNotes.length})
                        </p>
                        {detail.playerNotes.map((n) => (
                          <div
                            key={n.id}
                            className="rounded-xl border border-amber-400/15 bg-amber-500/8 p-3"
                          >
                            <p className="text-white/85">{n.note}</p>
                            <p className="mt-1 text-[11px] text-white/45">
                              {n.adminName} · {formatRelativeTime(n.createdAt)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {inspectorTab === 'history' ? (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-white/10 bg-[#0B0B0F] p-3 space-y-1.5 font-mono text-[11px]">
                        <p className="font-sans text-xs font-semibold text-white">Identifiers</p>
                        <p className="truncate text-white/70">
                          CitizenID: {detail.report.playerId}
                        </p>
                        <p className="truncate text-white/60">
                          Discord: {detail.playerIdentifiers.discord || '-'}
                        </p>
                        <p className="truncate text-white/60">
                          Steam: {detail.playerIdentifiers.steam || '-'}
                        </p>
                        <p className="truncate text-white/60">
                          Coords: {detail.report.playerCoords || '-'}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <p className="font-semibold text-white/75">
                          Report History ({detail.playerHistory.length})
                        </p>
                        {detail.playerHistory.map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => void selectReport(h.id)}
                            className="w-full cursor-pointer rounded-xl border border-white/8 bg-[#0B0B0F] p-2.5 text-left hover:border-violet-400/35"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-violet-300">#{h.id}</span>
                              <span className="text-[11px] text-white/55">{h.status}</span>
                            </div>
                            <p className="mt-1 truncate font-medium text-white">{h.subject}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {inspectorTab === 'actions' ? (
                    <div className="space-y-4">
                      {!bridgeConnected || !detail.report.playerOnline ? (
                        <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-amber-200">
                          Direct in-game actions require an active FiveM Bridge connection and the player to be online.
                        </div>
                      ) : null}

                      <div className="space-y-2 rounded-xl border border-white/10 bg-[#0B0B0F] p-3">
                        <label htmlFor="ingame-notify-msg" className="block font-semibold text-white">
                          Send In-Game Notification
                        </label>
                        <input
                          id="ingame-notify-msg"
                          type="text"
                          value={notifyMsg}
                          onChange={(e) => setNotifyMsg(e.target.value)}
                          placeholder="ox_lib:notify message to player..."
                          className="w-full rounded-lg border border-white/12 bg-[#141414] px-3 py-2 text-xs text-white focus:border-violet-400/60 focus:outline-none"
                        />
                        <GlassButton
                          type="button"
                          disabled={!bridgeConnected || !detail.report.playerOnline || !notifyMsg.trim()}
                          onClick={() => void handlePlayerAction('notify_player')}
                          className="w-full py-2 text-xs"
                        >
                          <Bell className="h-3.5 w-3.5" />
                          Send Notification
                        </GlassButton>
                      </div>

                      {user?.staffRole !== 'helper' ? (
                        <div className="space-y-2 rounded-xl border border-rose-400/20 bg-rose-500/8 p-3">
                          <label htmlFor="ingame-kick-reason" className="block font-semibold text-rose-200">
                            Kick Player from Server
                          </label>
                          <input
                            id="ingame-kick-reason"
                            type="text"
                            value={kickReason}
                            onChange={(e) => setKickReason(e.target.value)}
                            placeholder="Kick reason..."
                            className="w-full rounded-lg border border-white/12 bg-[#141414] px-3 py-2 text-xs text-white focus:border-rose-400/60 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={!bridgeConnected || !detail.report.playerOnline || !kickReason.trim()}
                            onClick={() => void handlePlayerAction('kick_player')}
                            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-rose-400/35 bg-rose-500/20 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/30 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            Kick Player
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </SpecularCard>
            </div>
          )}
        </div>
      </div>
    </PanelLayout>
  );
}
