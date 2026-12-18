import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckSquare,
  ImagePlus,
  Link2,
  Lock,
  Pencil,
  Plus,
  Save,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { GlassButton, LiquidButton } from '../ui/Primitives';
import { PreviewLinkCard } from './PreviewLinkCard';
import { apiRequest } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useToastStore } from '../../stores/useToastStore';
import { cn } from '../../lib/cn';
import type {
  DevChecklistItem,
  DevPriority,
  DevTaskItem,
  DevTaskStatus,
  DevTaskType,
} from '../../types/lumora';

export const DEV_AREAS = [
  'General',
  'Economy',
  'Jobs & Careers',
  'Police / EMS',
  'Gangs & PvP',
  'Vehicles',
  'UI / HUD',
  'Performance',
  'Admin Tools',
  'Website & Discord',
] as const;

export const DEV_STATUS_META: Record<
  DevTaskStatus,
  { label: string; badgeCls: string; dotCls: string }
> = {
  backlog: {
    label: 'Backlog',
    badgeCls: 'border-white/15 bg-white/8 text-white/75',
    dotCls: 'bg-white/45',
  },
  todo: {
    label: 'To Do',
    badgeCls: 'border-sky-400/30 bg-sky-500/15 text-sky-300',
    dotCls: 'bg-sky-400',
  },
  in_progress: {
    label: 'In Progress',
    badgeCls: 'border-violet-400/35 bg-violet-500/18 text-violet-200',
    dotCls: 'bg-violet-400',
  },
  testing: {
    label: 'Testing / QA',
    badgeCls: 'border-amber-400/35 bg-amber-500/15 text-amber-300',
    dotCls: 'bg-amber-400',
  },
  done: {
    label: 'Done',
    badgeCls: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
    dotCls: 'bg-emerald-400',
  },
};

export const DEV_PRIORITY_META: Record<DevPriority, { label: string; cls: string }> = {
  low: { label: 'Low', cls: 'border-white/15 bg-white/5 text-white/70' },
  medium: { label: 'Medium', cls: 'border-sky-400/30 bg-sky-500/12 text-sky-300' },
  high: { label: 'High', cls: 'border-amber-400/35 bg-amber-500/15 text-amber-300' },
  urgent: { label: 'Urgent', cls: 'border-rose-400/40 bg-rose-500/18 text-rose-300' },
};

export const DEV_TYPE_LABELS: Record<DevTaskType, string> = {
  feature: 'Feature',
  bug_fix: 'Bug Fix',
  improvement: 'Improvement',
  infra: 'Infrastructure',
};

interface TaskFormState {
  title: string;
  taskType: DevTaskType;
  area: string;
  status: DevTaskStatus;
  priority: DevPriority;
  targetVersion: string;
  assigneeName: string;
  dueDate: string;
  reason: string;
  notes: string;
  previewUrl: string;
  attachmentUrl: string;
  checklist: DevChecklistItem[];
}

function taskToForm(task: DevTaskItem | null): TaskFormState {
  if (!task) {
    return {
      title: '',
      taskType: 'feature',
      area: 'General',
      status: 'todo',
      priority: 'medium',
      targetVersion: '',
      assigneeName: '',
      dueDate: '',
      reason: '',
      notes: '',
      previewUrl: '',
      attachmentUrl: '',
      checklist: [],
    };
  }
  return {
    title: task.title,
    taskType: task.taskType,
    area: task.area,
    status: task.status,
    priority: task.priority,
    targetVersion: task.targetVersion || '',
    assigneeName: task.assigneeName || '',
    dueDate: task.dueDate || '',
    reason: task.reason || '',
    notes: task.notes || '',
    previewUrl: task.previewUrl || '',
    attachmentUrl: task.attachmentUrl || '',
    checklist: task.checklist || [],
  };
}

export function TaskDetailDrawer({
  open,
  task,
  isCreating,
  canEditBoard,
  onClose,
  onSaved,
  onDeleted,
}: {
  open: boolean;
  task: DevTaskItem | null;
  isCreating: boolean;
  canEditBoard: boolean;
  onClose: () => void;
  onSaved: (task: DevTaskItem) => void;
  onDeleted: (taskId: number) => void;
}) {
  const pushToast = useToastStore((s) => s.push);
  const [editMode, setEditMode] = useState(isCreating);
  const [form, setForm] = useState<TaskFormState>(() => taskToForm(task));
  const [newCheckText, setNewCheckText] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyChecklist, setBusyChecklist] = useState(false);

  useEffect(() => {
    setEditMode(isCreating);
    setForm(taskToForm(task));
    setNewCheckText('');
  }, [task, isCreating, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const inputCls =
    'mt-1.5 w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none';
  const selectCls =
    'mt-1.5 w-full min-w-0 rounded-xl border border-white/12 bg-[#0B0B0F] px-3.5 py-2.5 text-sm leading-5 text-white focus:border-violet-400/60 focus:outline-none';

  const handleUploadImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiRequest<{ url: string }>('/api/dev-workspace/upload', {
        method: 'POST',
        body: fd,
      });
      setForm((p) => ({ ...p, attachmentUrl: res.url }));
      pushToast({ tone: 'success', title: 'Reference image uploaded' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Image upload failed',
        description: (err as Error).message,
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const persistChecklist = async (nextChecklist: DevChecklistItem[]) => {
    setForm((p) => ({ ...p, checklist: nextChecklist }));
    if (!task || editMode || !canEditBoard) return;

    setBusyChecklist(true);
    try {
      const res = await apiRequest<{ task: DevTaskItem }>(
        `/api/dev-workspace/tasks/${task.id}/checklist`,
        {
          method: 'PATCH',
          body: JSON.stringify({ checklist: nextChecklist }),
        }
      );
      if (res.task) onSaved(res.task);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Failed to update checklist',
        description: (err as Error).message,
      });
    } finally {
      setBusyChecklist(false);
    }
  };

  const handleAddChecklistItem = () => {
    const text = newCheckText.trim();
    if (!text) return;
    const next: DevChecklistItem[] = [
      ...form.checklist,
      { id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text, done: false },
    ];
    setNewCheckText('');
    void persistChecklist(next);
  };

  const handleToggleChecklistItem = (id: string) => {
    if (!canEditBoard) return;
    const next = form.checklist.map((item) =>
      item.id === id ? { ...item, done: !item.done } : item
    );
    void persistChecklist(next);
  };

  const handleRemoveChecklistItem = (id: string) => {
    if (!canEditBoard) return;
    const next = form.checklist.filter((item) => item.id !== id);
    void persistChecklist(next);
  };

  const handleQuickStatus = async (nextStatus: DevTaskStatus) => {
    if (!task || !canEditBoard) return;
    try {
      const res = await apiRequest<{ task: DevTaskItem }>(
        `/api/dev-workspace/tasks/${task.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      if (res.task) {
        onSaved(res.task);
        pushToast({
          tone: 'success',
          title: `Moved to ${DEV_STATUS_META[nextStatus].label}`,
        });
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not update status',
        description: (err as Error).message,
      });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEditBoard) return;
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        taskType: form.taskType,
        area: form.area,
        status: form.status,
        priority: form.priority,
        targetVersion: form.targetVersion.trim() || null,
        assigneeName: form.assigneeName.trim() || null,
        dueDate: form.dueDate || null,
        reason: form.reason.trim(),
        notes: form.notes.trim(),
        previewUrl: form.previewUrl.trim() || null,
        attachmentUrl: form.attachmentUrl.trim() || null,
        checklist: form.checklist,
      };

      const res =
        isCreating || !task
          ? await apiRequest<{ task: DevTaskItem }>('/api/dev-workspace/tasks', {
              method: 'POST',
              body: JSON.stringify(payload),
            })
          : await apiRequest<{ task: DevTaskItem }>(`/api/dev-workspace/tasks/${task.id}`, {
              method: 'PUT',
              body: JSON.stringify(payload),
            });

      if (res.task) {
        onSaved(res.task);
        pushToast({
          tone: 'success',
          title: isCreating ? 'Dev task created' : 'Dev task updated',
        });
        if (isCreating) {
          onClose();
        } else {
          setEditMode(false);
        }
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Failed to save task',
        description: (err as Error).message,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!task || !canEditBoard) return;
    if (!window.confirm(`Delete task "${task.title}" from the Dev Board?`)) return;
    try {
      await apiRequest(`/api/dev-workspace/tasks/${task.id}`, { method: 'DELETE' });
      pushToast({ tone: 'success', title: 'Task removed from Dev Board' });
      onDeleted(task.id);
      onClose();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Failed to delete task',
        description: (err as Error).message,
      });
    }
  };

  const doneCount = form.checklist.filter((c) => c.done).length;
  const totalCount = form.checklist.length;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close task detail drawer"
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
      />

      <aside
        aria-label={isCreating ? 'Create Dev Task' : 'Dev Task Details'}
        className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-white/12 bg-[#0B0B0F] shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {task ? (
              <span className="rounded-md border border-white/12 bg-white/5 px-2 py-0.5 font-mono text-[11px] text-white/65">
                DEV-{task.id}
              </span>
            ) : (
              <span className="rounded-md border border-violet-400/35 bg-violet-500/15 px-2 py-0.5 font-mono text-[11px] text-violet-200">
                New Task
              </span>
            )}
            {!canEditBoard ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-white/70">
                <Lock className="h-3 w-3" />
                Read-Only
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {canEditBoard && task && !editMode ? (
              <>
                <button
                  type="button"
                  onClick={() => setEditMode(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/10"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  aria-label="Delete task"
                  className="inline-flex cursor-pointer items-center rounded-lg border border-rose-400/25 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {editMode && canEditBoard ? (
            <form id="dev-task-form" onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="dt-title" className="block text-xs font-medium text-white/75">
                  Task Title
                </label>
                <input
                  id="dt-title"
                  type="text"
                  required
                  minLength={3}
                  maxLength={160}
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Rework Mechanic Crafting Bench & Tool Durability"
                  className={inputCls}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="dt-status" className="block text-xs font-medium text-white/75">
                    Status Column
                  </label>
                  <select
                    id="dt-status"
                    value={form.status}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, status: e.target.value as DevTaskStatus }))
                    }
                    className={selectCls}
                  >
                    <option value="backlog">Backlog</option>
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="testing">Testing / QA</option>
                    <option value="done">Done</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="dt-priority" className="block text-xs font-medium text-white/75">
                    Priority
                  </label>
                  <select
                    id="dt-priority"
                    value={form.priority}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, priority: e.target.value as DevPriority }))
                    }
                    className={selectCls}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="dt-type" className="block text-xs font-medium text-white/75">
                    Work Type
                  </label>
                  <select
                    id="dt-type"
                    value={form.taskType}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, taskType: e.target.value as DevTaskType }))
                    }
                    className={selectCls}
                  >
                    <option value="feature">Feature</option>
                    <option value="bug_fix">Bug Fix</option>
                    <option value="improvement">Improvement</option>
                    <option value="infra">Infrastructure</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="dt-area" className="block text-xs font-medium text-white/75">
                    System Area
                  </label>
                  <select
                    id="dt-area"
                    value={form.area}
                    onChange={(e) => setForm((p) => ({ ...p, area: e.target.value }))}
                    className={selectCls}
                  >
                    {DEV_AREAS.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="dt-version" className="block text-xs font-medium text-white/75">
                    Target Version (Optional)
                  </label>
                  <input
                    id="dt-version"
                    type="text"
                    maxLength={32}
                    value={form.targetVersion}
                    onChange={(e) => setForm((p) => ({ ...p, targetVersion: e.target.value }))}
                    placeholder="v2.5.0"
                    className={cn(inputCls, 'font-mono')}
                  />
                </div>

                <div>
                  <label htmlFor="dt-assignee" className="block text-xs font-medium text-white/75">
                    Assignee (Optional)
                  </label>
                  <input
                    id="dt-assignee"
                    type="text"
                    maxLength={80}
                    value={form.assigneeName}
                    onChange={(e) => setForm((p) => ({ ...p, assigneeName: e.target.value }))}
                    placeholder="Developer name"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label htmlFor="dt-due" className="block text-xs font-medium text-white/75">
                    Target Date (Optional)
                  </label>
                  <input
                    id="dt-due"
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))}
                    className={cn(inputCls, 'font-mono')}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="dt-reason" className="block text-xs font-medium text-white/75">
                  Server Impact / Reason
                </label>
                <textarea
                  id="dt-reason"
                  rows={2}
                  maxLength={2500}
                  value={form.reason}
                  onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
                  placeholder="Why this task matters for Lumora Roleplay gameplay or stability."
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="dt-notes" className="block text-xs font-medium text-white/75">
                  Technical Notes & Implementation Details
                </label>
                <textarea
                  id="dt-notes"
                  rows={5}
                  maxLength={8000}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Write specs, resource names, config keys, or testing steps..."
                  className={inputCls}
                />
              </div>

              {/* Checklist Builder */}
              <div className="rounded-xl border border-white/10 bg-[#141414] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">Checklist Sub-tasks</span>
                  <span className="font-mono text-[11px] text-white/55">
                    {doneCount}/{totalCount} completed
                  </span>
                </div>

                {form.checklist.length > 0 ? (
                  <ul className="space-y-2">
                    {form.checklist.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-[#0B0B0F] px-3 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleChecklistItem(item.id)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                        >
                          {item.done ? (
                            <CheckSquare className="h-4 w-4 shrink-0 text-emerald-400" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-white/40" />
                          )}
                          <span
                            className={cn(
                              'truncate',
                              item.done ? 'line-through text-white/45' : 'text-white/85'
                            )}
                          >
                            {item.text}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveChecklistItem(item.id)}
                          aria-label={`Remove sub-task ${item.text}`}
                          className="cursor-pointer rounded p-1 text-white/45 hover:bg-white/10 hover:text-rose-300"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="flex gap-2">
                  <label htmlFor="dt-new-check-edit" className="sr-only">
                    Add checklist sub-task
                  </label>
                  <input
                    id="dt-new-check-edit"
                    type="text"
                    value={newCheckText}
                    onChange={(e) => setNewCheckText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddChecklistItem();
                      }
                    }}
                    placeholder="Add a sub-task and press Enter..."
                    className="flex-1 rounded-lg border border-white/12 bg-[#0B0B0F] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddChecklistItem}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/12 bg-white/8 px-3 py-2 text-xs font-medium text-white hover:bg-white/14"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              {/* Preview Link & Screenshot */}
              <div className="space-y-3">
                <div>
                  <label htmlFor="dt-preview-url" className="block text-xs font-medium text-white/75">
                    Reference / Preview Link (Optional)
                  </label>
                  <input
                    id="dt-preview-url"
                    type="url"
                    maxLength={512}
                    value={form.previewUrl}
                    onChange={(e) => setForm((p) => ({ ...p, previewUrl: e.target.value }))}
                    placeholder="https://youtube.com/... or https://forum.cfx.re/..."
                    className={inputCls}
                  />
                  {form.previewUrl.trim() ? (
                    <div className="mt-2.5">
                      <PreviewLinkCard url={form.previewUrl} />
                    </div>
                  ) : null}
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="dt-attachment-url"
                      className="block text-xs font-medium text-white/75"
                    >
                      Reference Screenshot (Optional)
                    </label>
                    <label
                      htmlFor="dt-attachment-file"
                      className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-violet-200"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
                      <input
                        id="dt-attachment-file"
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={(e) => void handleUploadImage(e)}
                        disabled={uploading}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      id="dt-attachment-url"
                      type="text"
                      maxLength={512}
                      value={form.attachmentUrl}
                      onChange={(e) => setForm((p) => ({ ...p, attachmentUrl: e.target.value }))}
                      placeholder="/uploads/dev/... or image URL"
                      className="w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                    />
                    {form.attachmentUrl ? (
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, attachmentUrl: '' }))}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-white/12 bg-white/5 px-3 py-2.5 text-xs font-medium text-white/75 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Clear</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </form>
          ) : task ? (
            /* Notion-style Read/Interactive Page View */
            <div className="space-y-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                      DEV_STATUS_META[task.status].badgeCls
                    )}
                  >
                    {DEV_STATUS_META[task.status].label}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                      DEV_PRIORITY_META[task.priority].cls
                    )}
                  >
                    {DEV_PRIORITY_META[task.priority].label} Priority
                  </span>
                  <span className="rounded-full border border-white/12 bg-white/5 px-2.5 py-0.5 text-[11px] text-white/75">
                    {DEV_TYPE_LABELS[task.taskType]}
                  </span>
                  {task.requestId ? (
                    <span className="rounded-full border border-violet-400/25 bg-violet-500/12 px-2.5 py-0.5 font-mono text-[11px] text-violet-200">
                      From Request #{task.requestId}
                    </span>
                  ) : null}
                </div>

                <h2 className="mt-3 text-xl font-bold tracking-[-0.01em] text-white">
                  {task.title}
                </h2>
              </div>

              {/* Notion-style Property Table */}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl border border-white/10 bg-[#141414] p-4 text-xs">
                <div>
                  <dt className="text-white/45">Status</dt>
                  <dd className="mt-1">
                    {canEditBoard ? (
                      <select
                        aria-label="Change task status"
                        value={task.status}
                        onChange={(e) => void handleQuickStatus(e.target.value as DevTaskStatus)}
                        className="h-8 w-full rounded-lg border border-white/12 bg-[#0B0B0F] px-2.5 text-xs font-medium text-white focus:border-violet-400/60 focus:outline-none"
                      >
                        <option value="backlog">Backlog</option>
                        <option value="todo">To Do</option>
                        <option value="in_progress">In Progress</option>
                        <option value="testing">Testing / QA</option>
                        <option value="done">Done</option>
                      </select>
                    ) : (
                      <span className="font-medium text-white">
                        {DEV_STATUS_META[task.status].label}
                      </span>
                    )}
                  </dd>
                </div>

                <div>
                  <dt className="text-white/45">System Area</dt>
                  <dd className="mt-1 font-medium text-white">{task.area}</dd>
                </div>

                <div>
                  <dt className="text-white/45">Assignee</dt>
                  <dd className="mt-1 font-medium text-white">
                    {task.assigneeName || 'Unassigned'}
                  </dd>
                </div>

                <div>
                  <dt className="text-white/45">Target Version</dt>
                  <dd className="mt-1 font-mono font-medium text-violet-300">
                    {task.targetVersion || 'Unscheduled'}
                  </dd>
                </div>

                <div>
                  <dt className="text-white/45">Target Date</dt>
                  <dd className="mt-1 font-mono text-white/80">{task.dueDate || '-'}</dd>
                </div>

                <div>
                  <dt className="text-white/45">Last Updated</dt>
                  <dd className="mt-1 font-mono text-white/75">
                    {formatDateTime(task.updatedAt)}
                  </dd>
                </div>
              </dl>

              {/* Reason callout */}
              {task.reason ? (
                <div className="rounded-xl border border-violet-400/25 bg-violet-500/[0.07] p-4">
                  <h3 className="text-xs font-semibold text-violet-200">
                    Why This Matters for Lumora
                  </h3>
                  <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-white/85">
                    {task.reason}
                  </p>
                </div>
              ) : null}

              {/* Interactive Checklist */}
              <div className="space-y-3 border-t border-white/10 pt-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">Checklist</h3>
                  {totalCount > 0 ? (
                    <span className="font-mono text-xs text-white/60">
                      {doneCount}/{totalCount} ({progressPct}%)
                    </span>
                  ) : null}
                </div>

                {totalCount > 0 ? (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full w-full origin-left rounded-full bg-violet-500 transition-transform duration-200"
                      style={{ transform: `scaleX(${progressPct / 100})` }}
                    />
                  </div>
                ) : null}

                {form.checklist.length === 0 ? (
                  <p className="text-xs text-white/50">No checklist sub-tasks added yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {form.checklist.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#141414] px-3.5 py-2.5 text-sm"
                      >
                        {canEditBoard ? (
                          <button
                            type="button"
                            disabled={busyChecklist}
                            onClick={() => handleToggleChecklistItem(item.id)}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                          >
                            {item.done ? (
                              <CheckSquare className="h-4 w-4 shrink-0 text-emerald-400" />
                            ) : (
                              <Square className="h-4 w-4 shrink-0 text-white/40" />
                            )}
                            <span
                              className={cn(
                                item.done ? 'line-through text-white/45' : 'text-white/90'
                              )}
                            >
                              {item.text}
                            </span>
                          </button>
                        ) : (
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            {item.done ? (
                              <CheckSquare className="h-4 w-4 shrink-0 text-emerald-400" />
                            ) : (
                              <Square className="h-4 w-4 shrink-0 text-white/35" />
                            )}
                            <span
                              className={cn(
                                item.done ? 'line-through text-white/45' : 'text-white/85'
                              )}
                            >
                              {item.text}
                            </span>
                          </div>
                        )}

                        {canEditBoard ? (
                          <button
                            type="button"
                            disabled={busyChecklist}
                            onClick={() => handleRemoveChecklistItem(item.id)}
                            aria-label={`Remove ${item.text}`}
                            className="cursor-pointer rounded p-1 text-white/40 hover:bg-white/10 hover:text-rose-300"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}

                {canEditBoard ? (
                  <div className="flex gap-2 pt-1">
                    <label htmlFor="dt-quick-check" className="sr-only">
                      Add checklist item
                    </label>
                    <input
                      id="dt-quick-check"
                      type="text"
                      value={newCheckText}
                      onChange={(e) => setNewCheckText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddChecklistItem();
                        }
                      }}
                      placeholder="Add sub-task..."
                      className="flex-1 rounded-xl border border-white/12 bg-[#141414] px-3.5 py-2 text-xs text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busyChecklist || !newCheckText.trim()}
                      onClick={handleAddChecklistItem}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-white/12 bg-white/8 px-3 py-2 text-xs font-medium text-white hover:bg-white/14 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                ) : null}
              </div>

              {/* Technical Notes */}
              <div className="space-y-2 border-t border-white/10 pt-5">
                <h3 className="text-sm font-semibold text-white">Notes & Implementation Plan</h3>
                {task.notes ? (
                  <p className="whitespace-pre-line text-sm leading-relaxed text-white/80">
                    {task.notes}
                  </p>
                ) : (
                  <p className="text-xs text-white/45">No technical notes written yet.</p>
                )}
              </div>

              {/* Preview Link & Attachment */}
              {task.previewUrl || task.attachmentUrl ? (
                <div className="space-y-3 border-t border-white/10 pt-5">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-white">
                    <Link2 className="h-4 w-4 text-violet-300" />
                    <span>Reference & Preview</span>
                  </h3>
                  {task.previewUrl ? <PreviewLinkCard url={task.previewUrl} /> : null}
                  {task.attachmentUrl ? (
                    <a
                      href={task.attachmentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block overflow-hidden rounded-xl border border-white/12 bg-black"
                    >
                      <img
                        src={task.attachmentUrl}
                        alt="Task reference attachment"
                        className="max-h-64 w-full object-cover"
                      />
                    </a>
                  ) : null}
                </div>
              ) : null}

              <p className="border-t border-white/10 pt-4 text-[11px] text-white/45">
                Created by {task.createdBy} · {formatDateTime(task.createdAt)}
                {task.updatedBy ? ` · Last edited by ${task.updatedBy}` : ''}
              </p>
            </div>
          ) : null}
        </div>

        {/* Drawer Footer for Edit/Create mode */}
        {editMode && canEditBoard ? (
          <div className="flex items-center justify-end gap-3 border-t border-white/10 px-5 py-4">
            <GlassButton
              type="button"
              onClick={() => {
                if (isCreating) onClose();
                else {
                  setForm(taskToForm(task));
                  setEditMode(false);
                }
              }}
            >
              Cancel
            </GlassButton>
            <LiquidButton type="submit" form="dev-task-form" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : isCreating ? 'Create Task' : 'Save Changes'}
            </LiquidButton>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
