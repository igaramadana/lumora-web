import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Newspaper,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Send,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { PanelLayout } from '../../components/layout/PanelLayout';
import {
  EmptyState,
  GlassButton,
  LiquidButton,
  SpecularCard,
  StatusBadge,
} from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import { formatDateTime, PATCH_CATEGORY_LABELS } from '../../lib/format';
import { useToastStore } from '../../stores/useToastStore';
import { cn } from '../../lib/cn';
import type {
  DiscordChannelOption,
  DiscordRoleOption,
  PatchNoteCategory,
  PatchNoteItem,
  PatchNotesDiscordSettings,
  PatchNoteStatus,
} from '../../types/lumora';

type AdminTab = 'releases' | 'discord';
type StatusFilter = 'all' | 'published' | 'draft';

interface PatchFormState {
  version: string;
  title: string;
  summary: string;
  category: PatchNoteCategory;
  bannerUrl: string;
  status: PatchNoteStatus;
  addedText: string;
  improvedText: string;
  fixedText: string;
  removedText: string;
  postToDiscord: boolean;
}

const EMPTY_FORM: PatchFormState = {
  version: '',
  title: '',
  summary: '',
  category: 'feature',
  bannerUrl: '',
  status: 'published',
  addedText: '',
  improvedText: '',
  fixedText: '',
  removedText: '',
  postToDiscord: true,
};

const CATEGORY_ACCENT_HEX: Record<PatchNoteCategory, string> = {
  major: '#8B5CF6',
  feature: '#7C3AED',
  fix: '#10B981',
  balance: '#F59E0B',
  maintenance: '#38BDF8',
};

function linesToArray(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s*/, '').trim())
    .filter((line) => line.length > 0);
}

function arrayToLines(items: string[]): string {
  return (items || []).join('\n');
}

export function PatchNotesAdminPage() {
  const pushToast = useToastStore((s) => s.push);

  const [activeTab, setActiveTab] = useState<AdminTab>('releases');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [notes, setNotes] = useState<PatchNoteItem[]>([]);
  const [discordSettings, setDiscordSettings] = useState<PatchNotesDiscordSettings>({
    channelId: '1575100206037467186',
    mentionMode: 'role',
    mentionRoleId: '1548998360596480040',
    mentionRoleLabel: 'Warga Lumora',
    autoPostOnPublish: true,
  });
  const [botConfigured, setBotConfigured] = useState(false);

  const [channels, setChannels] = useState<DiscordChannelOption[]>([]);
  const [roles, setRoles] = useState<DiscordRoleOption[]>([]);
  const [discordMetaLoading, setDiscordMetaLoading] = useState(false);
  const [discordMetaWarning, setDiscordMetaWarning] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [syncingId, setSyncingId] = useState<number | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<PatchNoteItem | null>(null);
  const [form, setForm] = useState<PatchFormState>(EMPTY_FORM);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiRequest<{
        notes: PatchNoteItem[];
        discordSettings: PatchNotesDiscordSettings;
        botConfigured: boolean;
      }>('/api/admin/patch-notes');
      setNotes(res.notes);
      setDiscordSettings(res.discordSettings);
      setBotConfigured(res.botConfigured);
    } catch (err) {
      setLoadError((err as Error).message || 'Failed to load patch notes.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDiscordMeta = useCallback(async () => {
    setDiscordMetaLoading(true);
    setDiscordMetaWarning(null);
    try {
      const res = await apiRequest<{
        botConnected: boolean;
        channels: DiscordChannelOption[];
        roles: DiscordRoleOption[];
        warning: string | null;
      }>('/api/admin/patch-notes/discord-meta');
      setChannels(res.channels);
      setRoles(res.roles);
      setDiscordMetaWarning(res.warning);
    } catch (err) {
      setDiscordMetaWarning((err as Error).message);
    } finally {
      setDiscordMetaLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    void loadDiscordMeta();
  }, [loadData, loadDiscordMeta]);

  const counts = useMemo(() => {
    let published = 0;
    let draft = 0;
    let synced = 0;
    for (const n of notes) {
      if (n.status === 'published') published += 1;
      else draft += 1;
      if (n.discordMessageId) synced += 1;
    }
    return { total: notes.length, published, draft, synced };
  }, [notes]);

  const filteredNotes = useMemo(() => {
    if (statusFilter === 'all') return notes;
    return notes.filter((n) => n.status === statusFilter);
  }, [notes, statusFilter]);

  const activeChannelName = useMemo(() => {
    const found = channels.find((c) => c.id === discordSettings.channelId);
    return found ? `#${found.name}` : `Channel ${discordSettings.channelId || 'not set'}`;
  }, [channels, discordSettings.channelId]);

  const activeRoleLabel = useMemo(() => {
    if (discordSettings.mentionMode === 'everyone') return '@everyone';
    if (discordSettings.mentionMode === 'none') return 'No Ping';
    const found = roles.find((r) => r.id === discordSettings.mentionRoleId);
    return found ? `@${found.name}` : `@${discordSettings.mentionRoleLabel || discordSettings.mentionRoleId}`;
  }, [roles, discordSettings]);

  const previewSections = useMemo(
    () => ({
      added: linesToArray(form.addedText),
      improved: linesToArray(form.improvedText),
      fixed: linesToArray(form.fixedText),
      removed: linesToArray(form.removedText),
    }),
    [form.addedText, form.improvedText, form.fixedText, form.removedText]
  );

  const openNewEditor = () => {
    setEditingNote(null);
    setForm({
      ...EMPTY_FORM,
      postToDiscord: discordSettings.autoPostOnPublish,
    });
    setActiveTab('releases');
    setEditorOpen(true);
  };

  const openEditEditor = (note: PatchNoteItem) => {
    setEditingNote(note);
    setForm({
      version: note.version,
      title: note.title,
      summary: note.summary,
      category: note.category,
      bannerUrl: note.bannerUrl || '',
      status: note.status,
      addedText: arrayToLines(note.sections.added),
      improvedText: arrayToLines(note.sections.improved),
      fixedText: arrayToLines(note.sections.fixed),
      removedText: arrayToLines(note.sections.removed),
      postToDiscord: Boolean(note.discordMessageId) || discordSettings.autoPostOnPublish,
    });
    setActiveTab('releases');
    setEditorOpen(true);
  };

  const handleBannerUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBanner(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiRequest<{ url: string }>('/api/cms/upload', {
        method: 'POST',
        body: fd,
      });
      setForm((prev) => ({ ...prev, bannerUrl: res.url }));
      pushToast({ tone: 'success', title: 'Banner uploaded' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Banner upload failed',
        description: (err as Error).message,
      });
    } finally {
      setUploadingBanner(false);
      e.target.value = '';
    }
  };

  const handleSaveNote = async (e: FormEvent) => {
    e.preventDefault();
    setSavingNote(true);
    try {
      const payload = {
        version: form.version.trim(),
        title: form.title.trim(),
        summary: form.summary.trim(),
        category: form.category,
        bannerUrl: form.bannerUrl.trim() || null,
        status: form.status,
        sections: previewSections,
        postToDiscord: form.status === 'published' ? form.postToDiscord : false,
      };

      const res = editingNote
        ? await apiRequest<{
            note: PatchNoteItem;
            discordSync: { ok: boolean; action?: string; error?: string } | null;
          }>(`/api/admin/patch-notes/${editingNote.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiRequest<{
            note: PatchNoteItem;
            discordSync: { ok: boolean; action?: string; error?: string } | null;
          }>('/api/admin/patch-notes', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      if (res.discordSync && !res.discordSync.ok) {
        pushToast({
          tone: 'error',
          title: 'Patch note saved, but Discord delivery failed',
          description: res.discordSync.error || 'Check Bot permissions in the target channel.',
        });
      } else if (res.discordSync?.ok) {
        pushToast({
          tone: 'success',
          title:
            res.discordSync.action === 'updated'
              ? 'Patch note updated & synced to Discord'
              : 'Patch note published & posted to Discord',
          description: `Delivered to ${activeChannelName}.`,
        });
      } else {
        pushToast({
          tone: 'success',
          title: form.status === 'published' ? 'Patch note published' : 'Draft saved',
        });
      }

      setEditorOpen(false);
      setEditingNote(null);
      await loadData();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not save patch note',
        description: (err as Error).message,
      });
    } finally {
      setSavingNote(false);
    }
  };

  const handleDiscordSync = async (note: PatchNoteItem, forceNew = false) => {
    setSyncingId(note.id);
    try {
      const res = await apiRequest<{
        note: PatchNoteItem;
        discordSync: { ok: boolean; action?: string };
      }>(`/api/admin/patch-notes/${note.id}/discord-sync`, {
        method: 'POST',
        body: JSON.stringify({ forceNew }),
      });

      pushToast({
        tone: 'success',
        title:
          res.discordSync.action === 'updated'
            ? 'Discord announcement updated'
            : 'Posted to Discord channel',
        description: `${note.version} synced to ${activeChannelName}.`,
      });
      await loadData();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Discord sync failed',
        description: (err as Error).message,
      });
    } finally {
      setSyncingId(null);
    }
  };

  const handleDeleteNote = async (note: PatchNoteItem) => {
    const confirmed = window.confirm(
      `Delete patch note "${note.version} ${note.title}" from the website?`
    );
    if (!confirmed) return;

    let deleteDiscord = false;
    if (note.discordMessageId) {
      deleteDiscord = window.confirm(
        'This patch note was also posted to Discord. Remove the Discord announcement message too?'
      );
    }

    try {
      const res = await apiRequest<{ discordWarning?: string | null }>(
        `/api/admin/patch-notes/${note.id}?deleteDiscord=${deleteDiscord ? 'true' : 'false'}`,
        { method: 'DELETE' }
      );
      if (res.discordWarning) {
        pushToast({
          tone: 'info',
          title: 'Deleted from website, Discord message unchanged',
          description: res.discordWarning,
        });
      } else {
        pushToast({ tone: 'success', title: 'Patch note deleted' });
      }
      await loadData();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Failed to delete patch note',
        description: (err as Error).message,
      });
    }
  };

  const handleSaveDiscordSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const matchedRole = roles.find((r) => r.id === discordSettings.mentionRoleId);
      const payload: PatchNotesDiscordSettings = {
        ...discordSettings,
        mentionRoleLabel: matchedRole?.name || discordSettings.mentionRoleLabel || 'Warga Lumora',
      };
      const res = await apiRequest<{ discordSettings: PatchNotesDiscordSettings }>(
        '/api/admin/patch-notes/discord-settings',
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        }
      );
      setDiscordSettings(res.discordSettings);
      pushToast({
        tone: 'success',
        title: 'Discord delivery settings saved',
        description: `Target channel set to ${activeChannelName}.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Failed to save Discord settings',
        description: (err as Error).message,
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const inputCls =
    'mt-1.5 w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none';
  const selectCls =
    'mt-1.5 h-[42px] w-full min-w-0 truncate rounded-xl border border-white/12 bg-[#0B0B0F] px-3.5 text-sm text-white focus:border-violet-400/60 focus:outline-none';

  return (
    <PanelLayout
      title="Patch Notes & Discord Updates"
      subtitle="Publish server updates to /patch-notes and broadcast rich embeds directly through the Lumora Discord Bot."
      actions={
        editorOpen ? (
          <GlassButton
            type="button"
            onClick={() => {
              setEditorOpen(false);
              setEditingNote(null);
            }}
            className="px-3.5 py-2 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Releases
          </GlassButton>
        ) : (
          <LiquidButton type="button" onClick={openNewEditor} className="px-4 py-2 text-xs">
            <Plus className="h-3.5 w-3.5" />
            New Patch Note
          </LiquidButton>
        )
      }
    >
      {editorOpen ? (
        <form onSubmit={handleSaveNote} className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
          {/* Editor form */}
          <SpecularCard className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
              <div>
                <h2 className="text-base font-semibold text-white">
                  {editingNote ? `Edit ${editingNote.version}` : 'Create Server Patch Note'}
                </h2>
                <p className="mt-0.5 text-xs text-white/55">
                  Write one changelog entry per line inside each category below.
                </p>
              </div>
              {editingNote?.discordJumpUrl ? (
                <a
                  href={editingNote.discordJumpUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-xs font-medium text-violet-200 hover:bg-violet-500/25"
                >
                  <span>Synced in Discord</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="pn-version" className="block text-xs font-medium text-white/75">
                  Version
                </label>
                <input
                  id="pn-version"
                  type="text"
                  required
                  maxLength={32}
                  value={form.version}
                  onChange={(e) => setForm((p) => ({ ...p, version: e.target.value }))}
                  placeholder="v2.4.0"
                  className={cn(inputCls, 'font-mono')}
                />
              </div>

              <div>
                <label htmlFor="pn-category" className="block text-xs font-medium text-white/75">
                  Category
                </label>
                <select
                  id="pn-category"
                  value={form.category}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, category: e.target.value as PatchNoteCategory }))
                  }
                  className={selectCls}
                >
                  <option value="major">Major Update</option>
                  <option value="feature">New Feature</option>
                  <option value="fix">Bug Fix</option>
                  <option value="balance">Economy & Balance</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </div>

              <div>
                <label htmlFor="pn-status" className="block text-xs font-medium text-white/75">
                  Status
                </label>
                <select
                  id="pn-status"
                  value={form.status}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, status: e.target.value as PatchNoteStatus }))
                  }
                  className={selectCls}
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="pn-title" className="block text-xs font-medium text-white/75">
                Release Title
              </label>
              <input
                id="pn-title"
                type="text"
                required
                minLength={3}
                maxLength={160}
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="City Economy Rebalance & Fishing Arena Expansion"
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="pn-summary" className="block text-xs font-medium text-white/75">
                Summary
              </label>
              <textarea
                id="pn-summary"
                rows={3}
                maxLength={2500}
                value={form.summary}
                onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
                placeholder="Short overview shown at the top of the patch note and inside the Discord embed."
                className={inputCls}
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="pn-banner-url" className="block text-xs font-medium text-white/75">
                  Banner Image URL (Optional)
                </label>
                <label
                  htmlFor="pn-banner-upload"
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-violet-200"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>{uploadingBanner ? 'Uploading...' : 'Upload Image'}</span>
                  <input
                    id="pn-banner-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => void handleBannerUpload(e)}
                    disabled={uploadingBanner}
                    className="sr-only"
                  />
                </label>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="pn-banner-url"
                  type="text"
                  maxLength={512}
                  value={form.bannerUrl}
                  onChange={(e) => setForm((p) => ({ ...p, bannerUrl: e.target.value }))}
                  placeholder="/uploads/media/... or https://..."
                  className="w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                />
                {form.bannerUrl ? (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, bannerUrl: '' }))}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-white/12 bg-white/5 px-3 py-2.5 text-xs font-medium text-white/75 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Clear</span>
                  </button>
                ) : null}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="pn-added" className="text-xs font-medium text-emerald-300">
                    Added (one per line)
                  </label>
                  <span className="font-mono text-[11px] text-white/45">
                    {previewSections.added.length}{' '}
                    {previewSections.added.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <textarea
                  id="pn-added"
                  rows={4}
                  value={form.addedText}
                  onChange={(e) => setForm((p) => ({ ...p, addedText: e.target.value }))}
                  placeholder="New coastal fishing pier with trophy weight leaderboard&#10;Added 4 custom police interceptor liveries"
                  className={inputCls}
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="pn-improved" className="text-xs font-medium text-violet-300">
                    Improved & Changed (one per line)
                  </label>
                  <span className="font-mono text-[11px] text-white/45">
                    {previewSections.improved.length}{' '}
                    {previewSections.improved.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <textarea
                  id="pn-improved"
                  rows={4}
                  value={form.improvedText}
                  onChange={(e) => setForm((p) => ({ ...p, improvedText: e.target.value }))}
                  placeholder="Rebalanced legal trucking payouts by route distance&#10;Reduced client tick usage in Legion Square"
                  className={inputCls}
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="pn-fixed" className="text-xs font-medium text-sky-300">
                    Bug Fixes (one per line)
                  </label>
                  <span className="font-mono text-[11px] text-white/45">
                    {previewSections.fixed.length}{' '}
                    {previewSections.fixed.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <textarea
                  id="pn-fixed"
                  rows={4}
                  value={form.fixedText}
                  onChange={(e) => setForm((p) => ({ ...p, fixedText: e.target.value }))}
                  placeholder="Fixed garage impound fee calculation on motorcycles&#10;Resolved /report image preview clipping on ultrawide monitors"
                  className={inputCls}
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="pn-removed" className="text-xs font-medium text-rose-300">
                    Removed (one per line)
                  </label>
                  <span className="font-mono text-[11px] text-white/45">
                    {previewSections.removed.length}{' '}
                    {previewSections.removed.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <textarea
                  id="pn-removed"
                  rows={4}
                  value={form.removedText}
                  onChange={(e) => setForm((p) => ({ ...p, removedText: e.target.value }))}
                  placeholder="Removed legacy holiday props around City Hall"
                  className={inputCls}
                />
              </div>
            </div>

            {form.status === 'published' ? (
              <div className="rounded-xl border border-white/10 bg-[#0B0B0F] p-4">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    id="pn-post-discord"
                    type="checkbox"
                    checked={form.postToDiscord}
                    onChange={(e) => setForm((p) => ({ ...p, postToDiscord: e.target.checked }))}
                    className="mt-0.5 h-4 w-4 rounded border-white/25 bg-[#141414] accent-violet-500"
                  />
                  <span className="text-xs leading-relaxed text-white/80">
                    <span className="block font-semibold text-white">
                      {editingNote?.discordMessageId
                        ? 'Update existing Discord embed on save'
                        : 'Post announcement to Discord immediately on publish'}
                    </span>
                    <span className="text-white/55">
                      Target: {activeChannelName} · Ping: {activeRoleLabel}
                    </span>
                  </span>
                </label>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 pt-4">
              <GlassButton
                type="button"
                onClick={() => {
                  setEditorOpen(false);
                  setEditingNote(null);
                }}
              >
                Cancel
              </GlassButton>
              <LiquidButton type="submit" disabled={savingNote}>
                <Save className="h-4 w-4" />
                {savingNote
                  ? 'Saving...'
                  : form.status === 'published'
                    ? editingNote
                      ? 'Save & Update Release'
                      : 'Publish Release'
                    : 'Save Draft'}
              </LiquidButton>
            </div>
          </SpecularCard>

          {/* Live Discord Embed Preview */}
          <div className="space-y-4">
            <SpecularCard className="p-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-white">Discord Embed Preview</h2>
                  <p className="mt-0.5 font-mono text-[11px] text-white/50">
                    {activeChannelName}
                  </p>
                </div>
                <span className="rounded-full border border-white/12 bg-white/5 px-2.5 py-0.5 font-mono text-[11px] text-white/70">
                  Bot API v10
                </span>
              </div>

              <div className="mt-4 rounded-xl bg-[#1E1F22] p-4 text-left">
                <div className="flex items-center gap-2">
                  <img
                    src="/brandlogo/logo_lumora_violet.svg"
                    alt="Lumora Bot"
                    className="h-6 w-6 rounded-full bg-[#0F0F0F] p-1"
                  />
                  <span className="text-xs font-semibold text-white">Lumora Roleplay</span>
                  <span className="rounded bg-[#5865F2] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                    APP
                  </span>
                </div>

                {discordSettings.mentionMode !== 'none' ? (
                  <p className="mt-2 text-xs font-medium text-[#C9CDFB]">{activeRoleLabel}</p>
                ) : null}

                <div
                  className="mt-2 rounded-lg bg-[#2B2D31] p-3.5"
                  style={{ borderLeft: `4px solid ${CATEGORY_ACCENT_HEX[form.category]}` }}
                >
                  <p className="text-[11px] font-semibold text-white/70">
                    Lumora Roleplay · {PATCH_CATEGORY_LABELS[form.category]}
                  </p>
                  <p className="mt-1 text-sm font-bold text-[#00A8FC]">
                    [{form.version.trim() || 'v1.0.0'}] {form.title.trim() || 'Release Title'}
                  </p>
                  {form.summary.trim() ? (
                    <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-white/80">
                      {form.summary.trim()}
                    </p>
                  ) : null}

                  <div className="mt-3 space-y-2.5 text-xs">
                    {previewSections.added.length > 0 ? (
                      <div>
                        <p className="font-semibold text-white">
                          + Added ({previewSections.added.length})
                        </p>
                        <ul className="mt-1 space-y-0.5 text-white/80">
                          {previewSections.added.slice(0, 5).map((item, i) => (
                            <li key={i}>• {item}</li>
                          ))}
                          {previewSections.added.length > 5 ? (
                            <li className="italic text-white/50">
                              ...and {previewSections.added.length - 5} more
                            </li>
                          ) : null}
                        </ul>
                      </div>
                    ) : null}

                    {previewSections.improved.length > 0 ? (
                      <div>
                        <p className="font-semibold text-white">
                          ~ Improved & Changed ({previewSections.improved.length})
                        </p>
                        <ul className="mt-1 space-y-0.5 text-white/80">
                          {previewSections.improved.slice(0, 5).map((item, i) => (
                            <li key={i}>• {item}</li>
                          ))}
                          {previewSections.improved.length > 5 ? (
                            <li className="italic text-white/50">
                              ...and {previewSections.improved.length - 5} more
                            </li>
                          ) : null}
                        </ul>
                      </div>
                    ) : null}

                    {previewSections.fixed.length > 0 ? (
                      <div>
                        <p className="font-semibold text-white">
                          ✓ Bug Fixes ({previewSections.fixed.length})
                        </p>
                        <ul className="mt-1 space-y-0.5 text-white/80">
                          {previewSections.fixed.slice(0, 5).map((item, i) => (
                            <li key={i}>• {item}</li>
                          ))}
                          {previewSections.fixed.length > 5 ? (
                            <li className="italic text-white/50">
                              ...and {previewSections.fixed.length - 5} more
                            </li>
                          ) : null}
                        </ul>
                      </div>
                    ) : null}

                    {previewSections.removed.length > 0 ? (
                      <div>
                        <p className="font-semibold text-white">
                          - Removed ({previewSections.removed.length})
                        </p>
                        <ul className="mt-1 space-y-0.5 text-white/80">
                          {previewSections.removed.slice(0, 4).map((item, i) => (
                            <li key={i}>• {item}</li>
                          ))}
                          {previewSections.removed.length > 4 ? (
                            <li className="italic text-white/50">
                              ...and {previewSections.removed.length - 4} more
                            </li>
                          ) : null}
                        </ul>
                      </div>
                    ) : null}
                  </div>

                  {form.bannerUrl.trim() ? (
                    <img
                      src={form.bannerUrl.trim()}
                      alt="Banner preview"
                      className="mt-3 max-h-40 w-full rounded-md object-cover"
                    />
                  ) : null}

                  <p className="mt-3 text-[11px] text-white/50">
                    Published via Lumora Web Portal · Today
                  </p>
                </div>

                <div className="mt-2 inline-flex items-center gap-1.5 rounded bg-[#4E5058] px-3 py-1.5 text-xs font-medium text-white">
                  <span>Read Full Patch Notes</span>
                  <ExternalLink className="h-3 w-3" />
                </div>
              </div>
            </SpecularCard>
          </div>
        </form>
      ) : (
        <div className="space-y-6">
          {/* Top navigation tabs */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div
              role="tablist"
              aria-label="Patch notes management views"
              className="inline-flex rounded-full border border-white/12 bg-[#141414] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'releases'}
                onClick={() => setActiveTab('releases')}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors',
                  activeTab === 'releases'
                    ? 'bg-violet-600 text-white'
                    : 'text-white/65 hover:text-white'
                )}
              >
                <Newspaper className="h-3.5 w-3.5" />
                <span>Releases ({counts.total})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'discord'}
                onClick={() => setActiveTab('discord')}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors',
                  activeTab === 'discord'
                    ? 'bg-violet-600 text-white'
                    : 'text-white/65 hover:text-white'
                )}
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Discord Bot Settings</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs text-white/60">
              <span>Target Channel:</span>
              <span className="rounded-full border border-white/12 bg-[#141414] px-3 py-1 font-mono text-white/85">
                {activeChannelName}
              </span>
              <span className="hidden rounded-full border border-violet-400/25 bg-violet-500/12 px-2.5 py-1 font-mono text-violet-200 sm:inline-flex">
                {activeRoleLabel}
              </span>
            </div>
          </div>

          {activeTab === 'releases' ? (
            <>
              {/* Compact summary metrics */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-white/10 bg-[#141414] p-4">
                  <p className="text-xs text-white/55">Total Releases</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
                    {counts.total}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#141414] p-4">
                  <p className="text-xs text-white/55">Published on Website</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-300">
                    {counts.published}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#141414] p-4">
                  <p className="text-xs text-white/55">Drafts</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-300">
                    {counts.draft}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#141414] p-4">
                  <p className="text-xs text-white/55">Synced to Discord</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-violet-300">
                    {counts.synced}
                  </p>
                </div>
              </div>

              {/* Status filters */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(['all', 'published', 'draft'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      aria-pressed={statusFilter === st}
                      className={cn(
                        'cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium capitalize transition-colors',
                        statusFilter === st
                          ? 'border-violet-400/50 bg-violet-500/20 text-white'
                          : 'border-white/12 bg-[#141414] text-white/65 hover:text-white'
                      )}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <a
                  href="/patch-notes"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-violet-200"
                >
                  <span>Preview Public /patch-notes</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              {loading ? (
                <div
                  role="status"
                  aria-label="Loading patch notes"
                  className="h-48 animate-pulse motion-reduce:animate-none rounded-2xl bg-[#141414]"
                />
              ) : loadError ? (
                <SpecularCard className="p-6">
                  <p className="text-sm font-semibold text-rose-300">{loadError}</p>
                  <GlassButton
                    type="button"
                    onClick={() => void loadData()}
                    className="mt-3 px-3.5 py-2 text-xs"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </GlassButton>
                </SpecularCard>
              ) : filteredNotes.length === 0 ? (
                <EmptyState
                  icon={<Newspaper className="h-5 w-5" />}
                  title={notes.length === 0 ? 'No patch notes created yet' : 'No matching releases'}
                  description={
                    notes.length === 0
                      ? 'Create your first server update to publish it on /patch-notes and deliver it to Discord automatically.'
                      : 'Switch status filter to view other releases.'
                  }
                  action={
                    notes.length === 0 ? (
                      <LiquidButton type="button" onClick={openNewEditor} className="px-4 py-2 text-xs">
                        <Plus className="h-3.5 w-3.5" />
                        Create First Patch Note
                      </LiquidButton>
                    ) : undefined
                  }
                />
              ) : (
                <SpecularCard className="p-5">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-white/55">
                          <th className="py-2.5 pr-4 font-medium">Release</th>
                          <th className="py-2.5 pr-4 font-medium">Category</th>
                          <th className="py-2.5 pr-4 font-medium">Status</th>
                          <th className="py-2.5 pr-4 font-medium">Discord</th>
                          <th className="py-2.5 pr-4 font-medium">Updated</th>
                          <th className="py-2.5 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/8">
                        {filteredNotes.map((note) => {
                          const entryTotal =
                            note.sections.added.length +
                            note.sections.improved.length +
                            note.sections.fixed.length +
                            note.sections.removed.length;
                          const isSyncing = syncingId === note.id;

                          return (
                            <tr key={note.id} className="text-white/85 hover:bg-white/[0.02]">
                              <td className="py-3.5 pr-4">
                                <div className="flex items-center gap-2">
                                  <span className="rounded-md border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-violet-200">
                                    {note.version}
                                  </span>
                                  <span className="font-semibold text-white">{note.title}</span>
                                </div>
                                <p className="mt-1 text-[11px] text-white/50">
                                  {entryTotal} changelog entries · By {note.authorName}
                                </p>
                              </td>
                              <td className="py-3.5 pr-4 text-white/75">
                                {PATCH_CATEGORY_LABELS[note.category] || note.category}
                              </td>
                              <td className="py-3.5 pr-4">
                                <StatusBadge status={note.status} />
                              </td>
                              <td className="py-3.5 pr-4">
                                {note.discordJumpUrl ? (
                                  <a
                                    href={note.discordJumpUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 font-medium text-violet-300 hover:text-violet-200"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                    <span>Posted</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : (
                                  <span className="text-white/45">Not posted</span>
                                )}
                              </td>
                              <td className="py-3.5 pr-4 font-mono text-[11px] tabular-nums text-white/60">
                                {formatDateTime(note.publishedAt || note.updatedAt)}
                              </td>
                              <td className="py-3.5 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {note.status === 'published' ? (
                                    <button
                                      type="button"
                                      disabled={isSyncing}
                                      onClick={() => void handleDiscordSync(note, false)}
                                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-violet-400/30 bg-violet-500/15 px-2.5 py-1.5 text-[11px] font-medium text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
                                    >
                                      <Send className="h-3 w-3" />
                                      <span>
                                        {isSyncing
                                          ? 'Syncing...'
                                          : note.discordMessageId
                                            ? 'Sync Discord'
                                            : 'Post Discord'}
                                      </span>
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() => openEditEditor(note)}
                                    aria-label={`Edit ${note.version}`}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-white/80 hover:bg-white/10 hover:text-white"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteNote(note)}
                                    aria-label={`Delete ${note.version}`}
                                    className="inline-flex cursor-pointer items-center rounded-lg border border-rose-400/25 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </SpecularCard>
              )}
            </>
          ) : (
            /* Discord Bot Delivery Settings tab */
            <form onSubmit={handleSaveDiscordSettings} className="max-w-3xl space-y-6">
              <SpecularCard className="p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      Discord Channel & Role Ping Settings
                    </h2>
                    <p className="mt-1 text-xs text-white/60">
                      Announcements are posted directly by the Lumora Discord Bot. Ensure the bot has View Channel, Send Messages, and Embed Links permissions in the selected channel.
                    </p>
                  </div>
                  <GlassButton
                    type="button"
                    disabled={discordMetaLoading}
                    onClick={() => void loadDiscordMeta()}
                    className="px-3 py-1.5 text-xs"
                  >
                    <RefreshCw className={cn('h-3.5 w-3.5', discordMetaLoading && 'animate-spin')} />
                    Refresh Guild
                  </GlassButton>
                </div>

                {discordMetaWarning ? (
                  <div
                    role="status"
                    className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
                  >
                    {discordMetaWarning} You can still enter the Channel ID and Role ID manually below.
                  </div>
                ) : botConfigured && channels.length > 0 ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Connected to Lumora Discord Guild ({channels.length} text channels and{' '}
                      {roles.length} roles loaded).
                    </span>
                  </div>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2">
                  {channels.length > 0 ? (
                    <div>
                      <label
                        htmlFor="discord-channel-select"
                        className="block text-xs font-medium text-white/75"
                      >
                        Pick Channel from Server
                      </label>
                      <select
                        id="discord-channel-select"
                        value={channels.some((c) => c.id === discordSettings.channelId) ? discordSettings.channelId : ''}
                        onChange={(e) => {
                          if (e.target.value) {
                            setDiscordSettings((p) => ({ ...p, channelId: e.target.value }));
                          }
                        }}
                        className={selectCls}
                      >
                        <option value="">Custom Channel ID...</option>
                        {channels.map((ch) => (
                          <option key={ch.id} value={ch.id}>
                            {ch.categoryName ? `${ch.categoryName} / ` : ''}#{ch.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  <div>
                    <label
                      htmlFor="discord-channel-id"
                      className="block text-xs font-medium text-white/75"
                    >
                      Target Discord Channel ID
                    </label>
                    <input
                      id="discord-channel-id"
                      type="text"
                      required
                      value={discordSettings.channelId}
                      onChange={(e) =>
                        setDiscordSettings((p) => ({ ...p, channelId: e.target.value.trim() }))
                      }
                      placeholder="1575100206037467186"
                      className={cn(inputCls, 'font-mono')}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="discord-mention-mode"
                      className="block text-xs font-medium text-white/75"
                    >
                      Ping / Mention Mode
                    </label>
                    <select
                      id="discord-mention-mode"
                      value={discordSettings.mentionMode}
                      onChange={(e) =>
                        setDiscordSettings((p) => ({
                          ...p,
                          mentionMode: e.target.value as PatchNotesDiscordSettings['mentionMode'],
                        }))
                      }
                      className={selectCls}
                    >
                      <option value="role">Specific Role Ping</option>
                      <option value="everyone">@everyone</option>
                      <option value="none">No Ping (Silent)</option>
                    </select>
                  </div>

                  {discordSettings.mentionMode === 'role' && roles.length > 0 ? (
                    <div>
                      <label
                        htmlFor="discord-role-select"
                        className="block text-xs font-medium text-white/75"
                      >
                        Pick Role from Server
                      </label>
                      <select
                        id="discord-role-select"
                        value={roles.some((r) => r.id === discordSettings.mentionRoleId) ? discordSettings.mentionRoleId : ''}
                        onChange={(e) => {
                          const picked = roles.find((r) => r.id === e.target.value);
                          if (picked) {
                            setDiscordSettings((p) => ({
                              ...p,
                              mentionRoleId: picked.id,
                              mentionRoleLabel: picked.name,
                            }));
                          }
                        }}
                        className={selectCls}
                      >
                        <option value="">Custom Role ID...</option>
                        {roles.map((r) => (
                          <option key={r.id} value={r.id}>
                            @{r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  {discordSettings.mentionMode === 'role' ? (
                    <div>
                      <label
                        htmlFor="discord-role-id"
                        className="block text-xs font-medium text-white/75"
                      >
                        Mention Role ID
                      </label>
                      <input
                        id="discord-role-id"
                        type="text"
                        required
                        value={discordSettings.mentionRoleId}
                        onChange={(e) =>
                          setDiscordSettings((p) => ({ ...p, mentionRoleId: e.target.value.trim() }))
                        }
                        placeholder="1548998360596480040"
                        className={cn(inputCls, 'font-mono')}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B0B0F] p-4">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      id="discord-auto-post"
                      type="checkbox"
                      checked={discordSettings.autoPostOnPublish}
                      onChange={(e) =>
                        setDiscordSettings((p) => ({ ...p, autoPostOnPublish: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 rounded border-white/25 bg-[#141414] accent-violet-500"
                    />
                    <span className="text-xs leading-relaxed text-white/80">
                      <span className="block font-semibold text-white">
                        Automatically post to Discord when publishing
                      </span>
                      <span className="text-white/55">
                        When enabled, publishing a new patch note immediately sends the embed to{' '}
                        {activeChannelName} with {activeRoleLabel}.
                      </span>
                    </span>
                  </label>
                </div>

                <div className="flex justify-end border-t border-white/10 pt-4">
                  <LiquidButton type="submit" disabled={savingSettings}>
                    <Save className="h-4 w-4" />
                    {savingSettings ? 'Saving...' : 'Save Discord Settings'}
                  </LiquidButton>
                </div>
              </SpecularCard>
            </form>
          )}
        </div>
      )}
    </PanelLayout>
  );
}
