import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import {
  ArrowUpRight,
  Bug,
  CheckCircle2,
  CheckSquare,
  Columns3,
  GripVertical,
  ImagePlus,
  Inbox,
  Lightbulb,
  Link2,
  List,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { PanelLayout } from '../../components/layout/PanelLayout';
import {
  EmptyState,
  GlassButton,
  LiquidButton,
  RoleBadge,
  SpecularCard,
  StatusBadge,
} from '../../components/ui/Primitives';
import { PreviewLinkCard } from '../../components/dev/PreviewLinkCard';
import { PlayerIdeasTab } from '../../components/dev/PlayerIdeasTab';
import {
  DEV_AREAS,
  DEV_PRIORITY_META,
  DEV_STATUS_META,
  DEV_TYPE_LABELS,
  TaskDetailDrawer,
} from '../../components/dev/TaskDetailDrawer';
import { apiRequest } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import { cn } from '../../lib/cn';
import type {
  DevPriority,
  DevRequestItem,
  DevRequestStatus,
  DevRequestType,
  DevTaskItem,
  DevTaskStatus,
  DevTaskType,
  DevWorkspaceResponse,
} from '../../types/lumora';

type WorkspaceTab = 'board' | 'requests' | 'ideas';
type BoardView = 'kanban' | 'table';

const BOARD_COLUMNS: DevTaskStatus[] = ['backlog', 'todo', 'in_progress', 'testing', 'done'];

interface RequestFormState {
  requestType: DevRequestType;
  title: string;
  area: string;
  priority: DevPriority;
  description: string;
  reason: string;
  previewUrl: string;
  attachmentUrl: string;
}

const EMPTY_REQUEST_FORM: RequestFormState = {
  requestType: 'feature',
  title: '',
  area: 'General',
  priority: 'medium',
  description: '',
  reason: '',
  previewUrl: '',
  attachmentUrl: '',
};

export function DevWorkspacePage() {
  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.push);

  const [tab, setTab] = useState<WorkspaceTab>('board');
  const [boardView, setBoardView] = useState<BoardView>('kanban');

  const [data, setData] = useState<DevWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Board filters
  const [taskQuery, setTaskQuery] = useState('');
  const [taskTypeFilter, setTaskTypeFilter] = useState<'all' | DevTaskType>('all');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState<'all' | DevPriority>('all');

  // Task detail drawer & drag-and-drop state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [creatingTask, setCreatingTask] = useState(false);
  const [movingTaskId, setMovingTaskId] = useState<number | null>(null);
  const [dragTaskId, setDragTaskId] = useState<number | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<DevTaskStatus | null>(null);
  const [dragOverTaskId, setDragOverTaskId] = useState<number | null>(null);

  // Requests filters & form state
  const [reqStatusFilter, setReqStatusFilter] = useState<'all' | DevRequestStatus>('all');
  const [reqTypeFilter, setReqTypeFilter] = useState<'all' | DevRequestType>('all');
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqForm, setReqForm] = useState<RequestFormState>(EMPTY_REQUEST_FORM);
  const [submittingReq, setSubmittingReq] = useState(false);
  const [uploadingReqImg, setUploadingReqImg] = useState(false);

  // Request review inline state (Developer & Founder only)
  const [reviewingReqId, setReviewingReqId] = useState<number | null>(null);
  const [reviewDecision, setReviewDecision] = useState<'approved' | 'declined'>('approved');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewInitialStatus, setReviewInitialStatus] = useState<'backlog' | 'todo' | 'in_progress'>('todo');
  const [reviewTargetVersion, setReviewTargetVersion] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiRequest<DevWorkspaceResponse>('/api/dev-workspace');
      setData(res);
    } catch (err) {
      setLoadError((err as Error).message || 'Failed to load Dev Workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const canEditBoard = Boolean(data?.canEditBoard);
  const tasks = data?.tasks || [];
  const requests = data?.requests || [];

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );

  const filteredTasks = useMemo(() => {
    const q = taskQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (taskTypeFilter !== 'all' && t.taskType !== taskTypeFilter) return false;
      if (taskPriorityFilter !== 'all' && t.priority !== taskPriorityFilter) return false;
      if (!q) return true;
      const hay = `${t.title} ${t.area} ${t.notes} ${t.reason} ${t.targetVersion || ''} ${t.assigneeName || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [tasks, taskQuery, taskTypeFilter, taskPriorityFilter]);

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (reqStatusFilter !== 'all' && r.status !== reqStatusFilter) return false;
      if (reqTypeFilter !== 'all' && r.requestType !== reqTypeFilter) return false;
      return true;
    });
  }, [requests, reqStatusFilter, reqTypeFilter]);

  const openTaskDrawer = (taskId: number) => {
    setCreatingTask(false);
    setSelectedTaskId(taskId);
    setDrawerOpen(true);
  };

  const openCreateTaskDrawer = () => {
    if (!canEditBoard) return;
    setSelectedTaskId(null);
    setCreatingTask(true);
    setDrawerOpen(true);
  };

  const handleTaskSaved = (savedTask: DevTaskItem) => {
    setData((prev) => {
      if (!prev) return prev;
      const exists = prev.tasks.some((t) => t.id === savedTask.id);
      const nextTasks = exists
        ? prev.tasks.map((t) => (t.id === savedTask.id ? savedTask : t))
        : [savedTask, ...prev.tasks];
      return {
        ...prev,
        tasks: nextTasks,
        requests: prev.requests.map((r) =>
          r.linkedTaskId === savedTask.id ? { ...r, linkedTaskStatus: savedTask.status } : r
        ),
        summary: {
          ...prev.summary,
          totalTasks: nextTasks.length,
          activeTasks: nextTasks.filter((t) => t.status === 'in_progress' || t.status === 'testing').length,
          completedTasks: nextTasks.filter((t) => t.status === 'done').length,
        },
      };
    });
    setSelectedTaskId(savedTask.id);
  };

  const handleTaskDeleted = (taskId: number) => {
    setData((prev) => {
      if (!prev) return prev;
      const nextTasks = prev.tasks.filter((t) => t.id !== taskId);
      return {
        ...prev,
        tasks: nextTasks,
        requests: prev.requests.map((r) =>
          r.linkedTaskId === taskId ? { ...r, linkedTaskId: null, linkedTaskStatus: null } : r
        ),
        summary: {
          ...prev.summary,
          totalTasks: nextTasks.length,
          activeTasks: nextTasks.filter((t) => t.status === 'in_progress' || t.status === 'testing').length,
          completedTasks: nextTasks.filter((t) => t.status === 'done').length,
        },
      };
    });
    setSelectedTaskId(null);
  };

  const handleQuickMoveStatus = async (task: DevTaskItem, nextStatus: DevTaskStatus) => {
    if (!canEditBoard || task.status === nextStatus) return;
    setMovingTaskId(task.id);
    try {
      const res = await apiRequest<{ task: DevTaskItem }>(
        `/api/dev-workspace/tasks/${task.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      if (res.task) {
        handleTaskSaved(res.task);
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Failed to move task',
        description: (err as Error).message,
      });
    } finally {
      setMovingTaskId(null);
    }
  };

  const resetDragState = () => {
    setDragTaskId(null);
    setDragOverColumn(null);
    setDragOverTaskId(null);
  };

  const handleCardDragStart = (e: DragEvent<HTMLElement>, taskId: number) => {
    if (!canEditBoard) return;
    setDragTaskId(taskId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(taskId));
  };

  const handleColumnDragOver = (e: DragEvent<HTMLElement>, colStatus: DevTaskStatus) => {
    if (!canEditBoard || dragTaskId === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== colStatus) {
      setDragOverColumn(colStatus);
    }
  };

  const handleColumnDragLeave = (e: DragEvent<HTMLElement>, colStatus: DevTaskStatus) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      if (dragOverColumn === colStatus) {
        setDragOverColumn(null);
        setDragOverTaskId(null);
      }
    }
  };

  const handleCardDragOver = (
    e: DragEvent<HTMLElement>,
    colStatus: DevTaskStatus,
    targetTaskId: number
  ) => {
    if (!canEditBoard || dragTaskId === null) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== colStatus) setDragOverColumn(colStatus);
    if (dragOverTaskId !== targetTaskId) setDragOverTaskId(targetTaskId);
  };

  const handleDropToColumn = async (
    e: DragEvent<HTMLElement>,
    targetStatus: DevTaskStatus,
    beforeTaskId?: number | null
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canEditBoard || !data) {
      resetDragState();
      return;
    }

    const rawId = dragTaskId ?? Number(e.dataTransfer.getData('text/plain'));
    const draggedTask = data.tasks.find((t) => t.id === rawId);
    resetDragState();

    if (!draggedTask) return;

    const targetColTasks = data.tasks.filter(
      (t) => t.status === targetStatus && t.id !== draggedTask.id
    );

    let insertIdx = targetColTasks.length;
    if (beforeTaskId && beforeTaskId !== draggedTask.id) {
      const idx = targetColTasks.findIndex((t) => t.id === beforeTaskId);
      if (idx !== -1) insertIdx = idx;
    }

    const nextColList = [...targetColTasks];
    const movedTask: DevTaskItem = {
      ...draggedTask,
      status: targetStatus,
      completedAt:
        targetStatus === 'done'
          ? draggedTask.completedAt || new Date().toISOString()
          : null,
    };
    nextColList.splice(insertIdx, 0, movedTask);

    const positionMap = new Map<number, number>();
    nextColList.forEach((t, idx) => positionMap.set(t.id, idx + 1));

    const prevSnapshot = data;
    const nextTasks = data.tasks
      .map((t) => {
        if (t.id === draggedTask.id) {
          return { ...movedTask, position: positionMap.get(t.id) ?? 1 };
        }
        if (positionMap.has(t.id)) {
          return { ...t, position: positionMap.get(t.id)! };
        }
        return t;
      })
      .sort((a, b) => a.position - b.position);

    const statusChanged = draggedTask.status !== targetStatus;

    // Optimistic Notion-style instant drop
    setData({
      ...data,
      tasks: nextTasks,
      requests: data.requests.map((r) =>
        r.linkedTaskId === draggedTask.id ? { ...r, linkedTaskStatus: targetStatus } : r
      ),
      summary: {
        ...data.summary,
        activeTasks: nextTasks.filter(
          (t) => t.status === 'in_progress' || t.status === 'testing'
        ).length,
        completedTasks: nextTasks.filter((t) => t.status === 'done').length,
      },
    });

    try {
      await apiRequest('/api/dev-workspace/tasks/reorder', {
        method: 'PATCH',
        body: JSON.stringify({
          taskId: draggedTask.id,
          targetStatus,
          orderedIds: nextColList.map((t) => t.id),
        }),
      });
      if (statusChanged) {
        pushToast({
          tone: 'success',
          title: `Moved to ${DEV_STATUS_META[targetStatus].label}`,
        });
      }
    } catch (err) {
      setData(prevSnapshot);
      pushToast({
        tone: 'error',
        title: 'Could not save new card position',
        description: (err as Error).message,
      });
    }
  };

  const handleRequestImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReqImg(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiRequest<{ url: string }>('/api/dev-workspace/upload', {
        method: 'POST',
        body: fd,
      });
      setReqForm((p) => ({ ...p, attachmentUrl: res.url }));
      pushToast({ tone: 'success', title: 'Screenshot uploaded' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Upload failed',
        description: (err as Error).message,
      });
    } finally {
      setUploadingReqImg(false);
      e.target.value = '';
    }
  };

  const handleSubmitRequest = async (e: FormEvent) => {
    e.preventDefault();
    setSubmittingReq(true);
    try {
      const payload = {
        requestType: reqForm.requestType,
        title: reqForm.title.trim(),
        area: reqForm.area,
        priority: reqForm.priority,
        description: reqForm.description.trim(),
        reason: reqForm.reason.trim(),
        previewUrl: reqForm.previewUrl.trim() || null,
        attachmentUrl: reqForm.attachmentUrl.trim() || null,
      };
      await apiRequest('/api/dev-workspace/requests', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      pushToast({
        tone: 'success',
        title: 'Request submitted for Developer review',
        description: 'Track approval and live Dev Board progress right here.',
      });
      setReqForm(EMPTY_REQUEST_FORM);
      setShowRequestForm(false);
      await loadWorkspace();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Could not submit request',
        description: (err as Error).message,
      });
    } finally {
      setSubmittingReq(false);
    }
  };

  const openReviewBox = (reqItem: DevRequestItem, decision: 'approved' | 'declined') => {
    setReviewingReqId(reqItem.id);
    setReviewDecision(decision);
    setReviewNote('');
    setReviewInitialStatus('todo');
    setReviewTargetVersion('');
  };

  const handleSubmitReview = async (reqId: number) => {
    setSubmittingReview(true);
    try {
      const res = await apiRequest<{
        request: DevRequestItem;
        task: DevTaskItem | null;
      }>(`/api/dev-workspace/requests/${reqId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision: reviewDecision,
          decisionNote: reviewNote.trim(),
          initialStatus: reviewInitialStatus,
          targetVersion: reviewTargetVersion.trim() || null,
        }),
      });
      pushToast({
        tone: 'success',
        title:
          reviewDecision === 'approved'
            ? 'Request approved & added to Dev Board'
            : 'Request declined',
        description:
          reviewDecision === 'approved' && res.task
            ? `Created DEV-${res.task.id} in ${DEV_STATUS_META[res.task.status].label}.`
            : undefined,
      });
      setReviewingReqId(null);
      await loadWorkspace();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Review action failed',
        description: (err as Error).message,
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteRequest = async (reqItem: DevRequestItem) => {
    if (!window.confirm(`Delete request "${reqItem.title}"?`)) return;
    try {
      await apiRequest(`/api/dev-workspace/requests/${reqItem.id}`, { method: 'DELETE' });
      pushToast({ tone: 'success', title: 'Request deleted' });
      await loadWorkspace();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Failed to delete request',
        description: (err as Error).message,
      });
    }
  };

  const inputCls =
    'mt-1.5 w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none';
  const selectCls =
    'mt-1.5 w-full min-w-0 rounded-xl border border-white/12 bg-[#0B0B0F] px-3.5 py-2.5 text-sm leading-5 text-white focus:border-violet-400/60 focus:outline-none';

  const primaryAction =
    tab === 'board' && canEditBoard ? (
      <LiquidButton type="button" onClick={openCreateTaskDrawer} className="px-4 py-2 text-xs">
        <Plus className="h-3.5 w-3.5" />
        New Dev Task
      </LiquidButton>
    ) : (
      <LiquidButton
        type="button"
        onClick={() => {
          setTab('requests');
          setShowRequestForm(true);
        }}
        className="px-4 py-2 text-xs"
      >
        <Plus className="h-3.5 w-3.5" />
        Submit Feature / Bug
      </LiquidButton>
    );

  return (
    <PanelLayout
      title="Dev Board & Requests"
      subtitle="Internal development roadmap for staff. Developers & Founders manage tasks; all staff can track progress and submit feature or bug fix requests."
      actions={primaryAction}
    >
      <div className="space-y-6">
        {/* Top Tabs + Role Access Pill */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="Dev workspace sections"
            className="inline-flex rounded-full border border-white/12 bg-[#141414] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'board'}
              onClick={() => setTab('board')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors',
                tab === 'board' ? 'bg-violet-600 text-white' : 'text-white/65 hover:text-white'
              )}
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span>Dev Board ({data?.summary.totalTasks ?? 0})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'requests'}
              onClick={() => setTab('requests')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors',
                tab === 'requests' ? 'bg-violet-600 text-white' : 'text-white/65 hover:text-white'
              )}
            >
              <Inbox className="h-3.5 w-3.5" />
              <span>Staff Requests</span>
              {(data?.summary.pendingRequests ?? 0) > 0 ? (
                <span className="rounded-full bg-amber-500/25 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                  {data?.summary.pendingRequests}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'ideas'}
              onClick={() => setTab('ideas')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors',
                tab === 'ideas' ? 'bg-violet-600 text-white' : 'text-white/65 hover:text-white'
              )}
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span>Player Ideas</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {canEditBoard ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 font-medium text-violet-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Board Editor (Developer / Founder)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#141414] px-3 py-1 font-medium text-white/75">
                <Lock className="h-3.5 w-3.5 text-white/55" />
                Read-Only Board · Request Submission Enabled
              </span>
            )}
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-[#141414] p-4">
            <p className="text-xs text-white/55">Total Board Tasks</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
              {data?.summary.totalTasks ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#141414] p-4">
            <p className="text-xs text-white/55">In Progress / Testing</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-violet-300">
              {data?.summary.activeTasks ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#141414] p-4">
            <p className="text-xs text-white/55">Completed</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-300">
              {data?.summary.completedTasks ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#141414] p-4">
            <p className="text-xs text-white/55">Pending Staff Requests</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-300">
              {data?.summary.pendingRequests ?? 0}
            </p>
          </div>
        </div>

        {loading && !data ? (
          <div
            role="status"
            aria-label="Loading dev workspace"
            className="h-64 animate-pulse motion-reduce:animate-none rounded-2xl bg-[#141414]"
          />
        ) : loadError ? (
          <SpecularCard className="p-6">
            <p className="text-sm font-semibold text-rose-300">{loadError}</p>
            <GlassButton
              type="button"
              onClick={() => void loadWorkspace()}
              className="mt-3 px-3.5 py-2 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </GlassButton>
          </SpecularCard>
        ) : tab === 'board' ? (
          /* ====================== TAB 1: NOTION-STYLE DEV BOARD ====================== */
          <div className="space-y-5">
            {/* Board Toolbar */}
            <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#141414] p-3.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <div
                  role="group"
                  aria-label="Board display layout"
                  className="inline-flex rounded-xl border border-white/12 bg-[#0B0B0F] p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={boardView === 'kanban'}
                    onClick={() => setBoardView('kanban')}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                      boardView === 'kanban'
                        ? 'bg-violet-600 text-white'
                        : 'text-white/65 hover:text-white'
                    )}
                  >
                    <Columns3 className="h-3.5 w-3.5" />
                    <span>Board</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={boardView === 'table'}
                    onClick={() => setBoardView('table')}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                      boardView === 'table'
                        ? 'bg-violet-600 text-white'
                        : 'text-white/65 hover:text-white'
                    )}
                  >
                    <List className="h-3.5 w-3.5" />
                    <span>Table</span>
                  </button>
                </div>

                <div>
                  <label htmlFor="board-type-filter" className="sr-only">
                    Filter by work type
                  </label>
                  <select
                    id="board-type-filter"
                    value={taskTypeFilter}
                    onChange={(e) => setTaskTypeFilter(e.target.value as 'all' | DevTaskType)}
                    className="rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-2 text-xs leading-4 text-white focus:border-violet-400/60 focus:outline-none"
                  >
                    <option value="all">All Types</option>
                    <option value="feature">Feature</option>
                    <option value="bug_fix">Bug Fix</option>
                    <option value="improvement">Improvement</option>
                    <option value="infra">Infrastructure</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="board-priority-filter" className="sr-only">
                    Filter by priority
                  </label>
                  <select
                    id="board-priority-filter"
                    value={taskPriorityFilter}
                    onChange={(e) => setTaskPriorityFilter(e.target.value as 'all' | DevPriority)}
                    className="rounded-xl border border-white/12 bg-[#0B0B0F] px-3 py-2 text-xs leading-4 text-white focus:border-violet-400/60 focus:outline-none"
                  >
                    <option value="all">All Priorities</option>
                    <option value="urgent">Urgent</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>

              <div className="relative w-full lg:w-72">
                <label htmlFor="board-search" className="sr-only">
                  Search dev tasks
                </label>
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/45"
                  aria-hidden="true"
                />
                <input
                  id="board-search"
                  type="search"
                  value={taskQuery}
                  onChange={(e) => setTaskQuery(e.target.value)}
                  placeholder="Search task, area, version..."
                  className="h-9 w-full rounded-xl border border-white/12 bg-[#0B0B0F] pr-3 pl-9 text-xs text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                />
              </div>
            </div>

            {tasks.length === 0 ? (
              <EmptyState
                icon={<Columns3 className="h-5 w-5" />}
                title="No tasks on the Dev Board yet"
                description={
                  canEditBoard
                    ? 'Create your first development task or approve a pending staff request to populate the Notion-style board.'
                    : 'Developers and Founders have not queued any tasks yet. You can submit a Feature or Bug Fix request from the Requests tab.'
                }
                action={
                  canEditBoard ? (
                    <LiquidButton
                      type="button"
                      onClick={openCreateTaskDrawer}
                      className="px-4 py-2 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create First Task
                    </LiquidButton>
                  ) : (
                    <GlassButton
                      type="button"
                      onClick={() => {
                        setTab('requests');
                        setShowRequestForm(true);
                      }}
                      className="px-4 py-2 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Submit Feature / Bug Request
                    </GlassButton>
                  )
                }
              />
            ) : boardView === 'kanban' ? (
              <div className="space-y-2.5">
                {canEditBoard ? (
                  <p className="hidden items-center gap-1.5 text-[11px] text-white/50 sm:flex">
                    <GripVertical className="h-3.5 w-3.5 text-violet-300/80" aria-hidden="true" />
                    <span>
                      Drag any card between columns or drop above another card to reorder.
                    </span>
                  </p>
                ) : null}

                <div className="flex gap-4 overflow-x-auto pb-3">
                  {BOARD_COLUMNS.map((colStatus) => {
                    const colTasks = filteredTasks.filter((t) => t.status === colStatus);
                    const meta = DEV_STATUS_META[colStatus];
                    const isColumnDropTarget = dragTaskId !== null && dragOverColumn === colStatus;

                    return (
                      <section
                        key={colStatus}
                        aria-label={`${meta.label} column`}
                        onDragOver={(e) => handleColumnDragOver(e, colStatus)}
                        onDragLeave={(e) => handleColumnDragLeave(e, colStatus)}
                        onDrop={(e) => void handleDropToColumn(e, colStatus, null)}
                        className={cn(
                          'flex min-w-[272px] flex-1 flex-col rounded-2xl border p-3 transition-colors',
                          isColumnDropTarget
                            ? 'border-violet-400/60 bg-violet-500/[0.07]'
                            : 'border-white/10 bg-[#0F0F13]'
                        )}
                      >
                        <div className="mb-3 flex items-center justify-between px-1">
                          <h2
                            className={cn(
                              'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                              meta.badgeCls
                            )}
                          >
                            {meta.label}
                          </h2>
                          <span className="rounded-md bg-white/8 px-2 py-0.5 font-mono text-[11px] tabular-nums text-white/65">
                            {colTasks.length}
                          </span>
                        </div>

                        <div className="flex-1 space-y-2.5">
                          {colTasks.length === 0 ? (
                            <p
                              className={cn(
                                'rounded-xl border border-dashed px-3 py-6 text-center text-[11px] transition-colors',
                                isColumnDropTarget
                                  ? 'border-violet-400/60 bg-violet-500/10 text-violet-200'
                                  : 'border-white/10 text-white/40'
                              )}
                            >
                              {isColumnDropTarget
                                ? `Drop here to move to ${meta.label}`
                                : `No tasks in ${meta.label}`}
                            </p>
                          ) : (
                            colTasks.map((task) => {
                              const doneChk = task.checklist.filter((c) => c.done).length;
                              const totalChk = task.checklist.length;
                              const pct = totalChk > 0 ? Math.round((doneChk / totalChk) * 100) : 0;
                              const isDragging = dragTaskId === task.id;
                              const isDropBefore =
                                dragTaskId !== null &&
                                dragTaskId !== task.id &&
                                dragOverTaskId === task.id;

                              return (
                                <div key={task.id} className="relative">
                                  {isDropBefore ? (
                                    <div
                                      aria-hidden="true"
                                      className="mb-2 h-1 rounded-full bg-violet-400"
                                    />
                                  ) : null}
                                  <article
                                    draggable={canEditBoard}
                                    onDragStart={(e) => handleCardDragStart(e, task.id)}
                                    onDragEnd={resetDragState}
                                    onDragOver={(e) => handleCardDragOver(e, colStatus, task.id)}
                                    onDrop={(e) => void handleDropToColumn(e, colStatus, task.id)}
                                    className={cn(
                                      'rounded-xl border bg-[#141419] p-3.5 transition-colors',
                                      canEditBoard && 'cursor-grab active:cursor-grabbing',
                                      isDragging
                                        ? 'border-violet-400/50 opacity-45'
                                        : 'border-white/10 hover:border-violet-400/35'
                                    )}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={() => openTaskDrawer(task.id)}
                                        className="block min-w-0 flex-1 cursor-pointer text-left"
                                      >
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span
                                            className={cn(
                                              'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                                              DEV_PRIORITY_META[task.priority].cls
                                            )}
                                          >
                                            {DEV_PRIORITY_META[task.priority].label}
                                          </span>
                                          <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-white/70">
                                            {DEV_TYPE_LABELS[task.taskType]}
                                          </span>
                                          {task.targetVersion ? (
                                            <span className="font-mono text-[10px] text-violet-300">
                                              {task.targetVersion}
                                            </span>
                                          ) : null}
                                        </div>

                                        <h3 className="mt-2.5 text-sm font-semibold leading-snug text-white">
                                          {task.title}
                                        </h3>

                                        <p className="mt-1 text-[11px] text-white/50">
                                          {task.area}
                                          {task.assigneeName ? ` · ${task.assigneeName}` : ''}
                                        </p>

                                        {totalChk > 0 ? (
                                          <div className="mt-3 space-y-1">
                                            <div className="flex items-center justify-between text-[11px] text-white/60">
                                              <span className="inline-flex items-center gap-1">
                                                <CheckSquare className="h-3 w-3 text-violet-300" />
                                                Checklist
                                              </span>
                                              <span className="font-mono tabular-nums">
                                                {doneChk}/{totalChk}
                                              </span>
                                            </div>
                                            <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                                              <div
                                                className="h-full w-full origin-left rounded-full bg-violet-500"
                                                style={{ transform: `scaleX(${pct / 100})` }}
                                              />
                                            </div>
                                          </div>
                                        ) : null}

                                        {task.previewUrl || task.requestId ? (
                                          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-white/50">
                                            {task.requestId ? (
                                              <span className="font-mono text-violet-300/90">
                                                REQ-{task.requestId}
                                              </span>
                                            ) : null}
                                            {task.previewUrl ? (
                                              <span className="inline-flex items-center gap-1">
                                                <Link2 className="h-3 w-3" />
                                                Preview attached
                                              </span>
                                            ) : null}
                                          </div>
                                        ) : null}
                                      </button>

                                      {canEditBoard ? (
                                        <span
                                          title="Drag to move card"
                                          aria-hidden="true"
                                          className="mt-0.5 hidden shrink-0 text-white/30 sm:inline-flex"
                                        >
                                          <GripVertical className="h-4 w-4" />
                                        </span>
                                      ) : null}
                                    </div>

                                    {/* Compact fallback selector for touch screens */}
                                    {canEditBoard ? (
                                      <div className="mt-3 border-t border-white/8 pt-2.5 sm:hidden">
                                        <label htmlFor={`move-task-${task.id}`} className="sr-only">
                                          Move {task.title} to column
                                        </label>
                                        <select
                                          id={`move-task-${task.id}`}
                                          disabled={movingTaskId === task.id}
                                          value={task.status}
                                          onChange={(e) =>
                                            void handleQuickMoveStatus(
                                              task,
                                              e.target.value as DevTaskStatus
                                            )
                                          }
                                          className="w-full rounded-lg border border-white/10 bg-[#0B0B0F] px-2 py-1.5 text-[11px] leading-4 text-white/80 focus:border-violet-400/60 focus:outline-none disabled:opacity-50"
                                        >
                                          {BOARD_COLUMNS.map((st) => (
                                            <option key={st} value={st}>
                                              Move to: {DEV_STATUS_META[st].label}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    ) : null}
                                  </article>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Notion Database Table View */
              <SpecularCard className="p-5">
                {filteredTasks.length === 0 ? (
                  <p className="py-8 text-center text-sm text-white/55">
                    No tasks matched your current filters.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/10 text-white/55">
                          <th className="py-2.5 pr-4 font-medium">Task</th>
                          <th className="py-2.5 pr-4 font-medium">Status</th>
                          <th className="py-2.5 pr-4 font-medium">Priority</th>
                          <th className="py-2.5 pr-4 font-medium">Type</th>
                          <th className="py-2.5 pr-4 font-medium">Area</th>
                          <th className="py-2.5 pr-4 font-medium">Checklist</th>
                          <th className="py-2.5 pr-4 font-medium">Assignee</th>
                          <th className="py-2.5 font-medium text-right">Target</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/8">
                        {filteredTasks.map((task) => {
                          const doneChk = task.checklist.filter((c) => c.done).length;
                          const totalChk = task.checklist.length;
                          return (
                            <tr key={task.id} className="text-white/85 hover:bg-white/[0.02]">
                              <td className="py-3 pr-4">
                                <button
                                  type="button"
                                  onClick={() => openTaskDrawer(task.id)}
                                  className="cursor-pointer text-left font-semibold text-white hover:text-violet-200"
                                >
                                  <span className="mr-2 font-mono text-[11px] font-normal text-white/45">
                                    DEV-{task.id}
                                  </span>
                                  {task.title}
                                </button>
                              </td>
                              <td className="py-3 pr-4">
                                {canEditBoard ? (
                                  <select
                                    aria-label={`Status for ${task.title}`}
                                    disabled={movingTaskId === task.id}
                                    value={task.status}
                                    onChange={(e) =>
                                      void handleQuickMoveStatus(
                                        task,
                                        e.target.value as DevTaskStatus
                                      )
                                    }
                                    className="h-7 rounded-lg border border-white/12 bg-[#0B0B0F] px-2 text-[11px] text-white"
                                  >
                                    {BOARD_COLUMNS.map((st) => (
                                      <option key={st} value={st}>
                                        {DEV_STATUS_META[st].label}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span
                                    className={cn(
                                      'inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                                      DEV_STATUS_META[task.status].badgeCls
                                    )}
                                  >
                                    {DEV_STATUS_META[task.status].label}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 pr-4">
                                <span
                                  className={cn(
                                    'inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                                    DEV_PRIORITY_META[task.priority].cls
                                  )}
                                >
                                  {DEV_PRIORITY_META[task.priority].label}
                                </span>
                              </td>
                              <td className="py-3 pr-4 text-white/75">
                                {DEV_TYPE_LABELS[task.taskType]}
                              </td>
                              <td className="py-3 pr-4 text-white/70">{task.area}</td>
                              <td className="py-3 pr-4 font-mono tabular-nums text-white/70">
                                {totalChk > 0 ? `${doneChk}/${totalChk}` : '-'}
                              </td>
                              <td className="py-3 pr-4 text-white/75">
                                {task.assigneeName || 'Unassigned'}
                              </td>
                              <td className="py-3 text-right font-mono text-violet-300">
                                {task.targetVersion || '-'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </SpecularCard>
            )}
          </div>
        ) : tab === 'requests' ? (
          /* ====================== TAB 2: FEATURE & BUG REQUESTS ====================== */
          <div className="space-y-6">
            {showRequestForm ? (
              <SpecularCard className="p-6">
                <form onSubmit={handleSubmitRequest} className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
                    <div>
                      <h2 className="text-base font-semibold text-white">
                        Submit Feature or Bug Fix Request
                      </h2>
                      <p className="mt-0.5 text-xs text-white/60">
                        Explain clearly why this belongs in Lumora Roleplay so Developers & Founders can prioritize it fast.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowRequestForm(false)}
                      aria-label="Close request form"
                      className="rounded-lg p-1.5 text-white/55 hover:bg-white/10 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label htmlFor="req-type" className="block text-xs font-medium text-white/75">
                        Request Type
                      </label>
                      <select
                        id="req-type"
                        value={reqForm.requestType}
                        onChange={(e) =>
                          setReqForm((p) => ({
                            ...p,
                            requestType: e.target.value as DevRequestType,
                          }))
                        }
                        className={selectCls}
                      >
                        <option value="feature">Feature Request</option>
                        <option value="bug_fix">Bug Fix</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="req-area" className="block text-xs font-medium text-white/75">
                        System Area
                      </label>
                      <select
                        id="req-area"
                        value={reqForm.area}
                        onChange={(e) => setReqForm((p) => ({ ...p, area: e.target.value }))}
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
                      <label
                        htmlFor="req-priority"
                        className="block text-xs font-medium text-white/75"
                      >
                        Suggested Priority
                      </label>
                      <select
                        id="req-priority"
                        value={reqForm.priority}
                        onChange={(e) =>
                          setReqForm((p) => ({
                            ...p,
                            priority: e.target.value as DevPriority,
                          }))
                        }
                        className={selectCls}
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="req-title" className="block text-xs font-medium text-white/75">
                      Request Title
                    </label>
                    <input
                      id="req-title"
                      type="text"
                      required
                      minLength={3}
                      maxLength={160}
                      value={reqForm.title}
                      onChange={(e) => setReqForm((p) => ({ ...p, title: e.target.value }))}
                      placeholder={
                        reqForm.requestType === 'bug_fix'
                          ? 'EMS stretcher desync when entering Pillbox elevator'
                          : 'Add co-op delivery contract board for civilian jobs'
                      }
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="req-description"
                      className="block text-xs font-medium text-white/75"
                    >
                      {reqForm.requestType === 'bug_fix'
                        ? 'Bug Details & Steps to Reproduce'
                        : 'Feature Description'}
                    </label>
                    <textarea
                      id="req-description"
                      required
                      minLength={8}
                      rows={3}
                      maxLength={3000}
                      value={reqForm.description}
                      onChange={(e) => setReqForm((p) => ({ ...p, description: e.target.value }))}
                      placeholder={
                        reqForm.requestType === 'bug_fix'
                          ? 'Describe what breaks, where it happens, and how to reproduce it.'
                          : 'Describe how the feature should work in-game.'
                      }
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label htmlFor="req-reason" className="block text-xs font-medium text-violet-200">
                      Reason: Why should this be added to the server? (Required)
                    </label>
                    <textarea
                      id="req-reason"
                      required
                      minLength={10}
                      rows={3}
                      maxLength={2500}
                      value={reqForm.reason}
                      onChange={(e) => setReqForm((p) => ({ ...p, reason: e.target.value }))}
                      placeholder="Explain the roleplay benefit, player pain point solved, or server balance impact."
                      className={cn(inputCls, 'border-violet-400/25')}
                    />
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2">
                    <div>
                      <label
                        htmlFor="req-preview-url"
                        className="block text-xs font-medium text-white/75"
                      >
                        Preview / Reference Link (Optional)
                      </label>
                      <input
                        id="req-preview-url"
                        type="url"
                        maxLength={512}
                        value={reqForm.previewUrl}
                        onChange={(e) => setReqForm((p) => ({ ...p, previewUrl: e.target.value }))}
                        placeholder="YouTube, Cfx.re, Tebex, Streamable, GitHub, or image URL..."
                        className={inputCls}
                      />
                      {reqForm.previewUrl.trim() ? (
                        <div className="mt-2.5">
                          <PreviewLinkCard url={reqForm.previewUrl} />
                        </div>
                      ) : null}
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="req-attachment-url"
                          className="block text-xs font-medium text-white/75"
                        >
                          Reference Screenshot (Optional)
                        </label>
                        <label
                          htmlFor="req-attachment-upload"
                          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-violet-200"
                        >
                          <ImagePlus className="h-3.5 w-3.5" />
                          <span>{uploadingReqImg ? 'Uploading...' : 'Upload Image'}</span>
                          <input
                            id="req-attachment-upload"
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => void handleRequestImageUpload(e)}
                            disabled={uploadingReqImg}
                            className="sr-only"
                          />
                        </label>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <input
                          id="req-attachment-url"
                          type="text"
                          maxLength={512}
                          value={reqForm.attachmentUrl}
                          onChange={(e) =>
                            setReqForm((p) => ({ ...p, attachmentUrl: e.target.value }))
                          }
                          placeholder="/uploads/dev/... or direct image URL"
                          className="w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none"
                        />
                        {reqForm.attachmentUrl ? (
                          <button
                            type="button"
                            onClick={() => setReqForm((p) => ({ ...p, attachmentUrl: '' }))}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-white/12 bg-white/5 px-3 py-2.5 text-xs font-medium text-white/75 hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Clear</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 pt-4">
                    <GlassButton type="button" onClick={() => setShowRequestForm(false)}>
                      Cancel
                    </GlassButton>
                    <LiquidButton type="submit" disabled={submittingReq}>
                      <Send className="h-4 w-4" />
                      {submittingReq ? 'Submitting...' : 'Submit Request'}
                    </LiquidButton>
                  </div>
                </form>
              </SpecularCard>
            ) : null}

            {/* Request Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'pending', label: 'Pending Review' },
                    { id: 'approved', label: 'Approved' },
                    { id: 'declined', label: 'Declined' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    aria-pressed={reqStatusFilter === st.id}
                    onClick={() => setReqStatusFilter(st.id)}
                    className={cn(
                      'cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                      reqStatusFilter === st.id
                        ? 'border-violet-400/50 bg-violet-500/20 text-white'
                        : 'border-white/12 bg-[#141414] text-white/65 hover:text-white'
                    )}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {(['all', 'feature', 'bug_fix'] as const).map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    aria-pressed={reqTypeFilter === tp}
                    onClick={() => setReqTypeFilter(tp)}
                    className={cn(
                      'cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                      reqTypeFilter === tp
                        ? 'border-white/30 bg-white/12 text-white'
                        : 'border-white/10 bg-[#141414] text-white/60 hover:text-white'
                    )}
                  >
                    {tp === 'all' ? 'All Types' : tp === 'feature' ? 'Features' : 'Bug Fixes'}
                  </button>
                ))}
              </div>
            </div>

            {filteredRequests.length === 0 ? (
              <EmptyState
                icon={<Inbox className="h-5 w-5" />}
                title={
                  requests.length === 0
                    ? 'No feature or bug requests yet'
                    : 'No requests matched this filter'
                }
                description="Staff can propose server features or report bugs with a clear reason and optional preview link."
                action={
                  !showRequestForm ? (
                    <LiquidButton
                      type="button"
                      onClick={() => setShowRequestForm(true)}
                      className="px-4 py-2 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Submit Request
                    </LiquidButton>
                  ) : undefined
                }
              />
            ) : (
              <div className="space-y-4">
                {filteredRequests.map((reqItem) => {
                  const isOwnPending =
                    reqItem.requesterDiscordId === user?.discordId && reqItem.status === 'pending';
                  const canDelete = canEditBoard || isOwnPending;
                  const isReviewing = reviewingReqId === reqItem.id;

                  return (
                    <SpecularCard key={reqItem.id} className="p-5 sm:p-6">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] text-white/50">
                              REQ-{reqItem.id}
                            </span>
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                                reqItem.requestType === 'bug_fix'
                                  ? 'border-rose-400/35 bg-rose-500/15 text-rose-200'
                                  : 'border-violet-400/35 bg-violet-500/15 text-violet-200'
                              )}
                            >
                              {reqItem.requestType === 'bug_fix' ? (
                                <Bug className="h-3 w-3" />
                              ) : (
                                <Lightbulb className="h-3 w-3" />
                              )}
                              {reqItem.requestType === 'bug_fix' ? 'Bug Fix' : 'Feature Request'}
                            </span>
                            <span
                              className={cn(
                                'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                                DEV_PRIORITY_META[reqItem.priority].cls
                              )}
                            >
                              {DEV_PRIORITY_META[reqItem.priority].label}
                            </span>
                            <span className="rounded-full border border-white/12 bg-white/5 px-2.5 py-0.5 text-[11px] text-white/70">
                              {reqItem.area}
                            </span>
                            <StatusBadge status={reqItem.status} />
                          </div>

                          <h3 className="mt-2.5 text-base font-semibold text-white sm:text-lg">
                            {reqItem.title}
                          </h3>

                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-white/55">
                            <span>Requested by {reqItem.requesterName}</span>
                            <RoleBadge role={reqItem.requesterRole} />
                            <span className="font-mono text-[11px]">
                              {formatDateTime(reqItem.createdAt)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {reqItem.linkedTaskId && reqItem.linkedTaskStatus ? (
                            <button
                              type="button"
                              onClick={() => {
                                setTab('board');
                                openTaskDrawer(reqItem.linkedTaskId!);
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-500/25"
                            >
                              <span>
                                Board: {DEV_STATUS_META[reqItem.linkedTaskStatus].label}
                              </span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </button>
                          ) : null}

                          {canDelete ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteRequest(reqItem)}
                              aria-label={`Delete request ${reqItem.title}`}
                              className="inline-flex cursor-pointer items-center rounded-lg border border-rose-400/25 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-white/80">
                        {reqItem.description}
                      </p>

                      {/* Mandatory Reason block */}
                      <div className="mt-4 rounded-xl border border-violet-400/20 bg-violet-500/[0.06] p-3.5">
                        <p className="text-xs font-semibold text-violet-200">
                          Reason for Lumora Server
                        </p>
                        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-white/85">
                          {reqItem.reason}
                        </p>
                      </div>

                      {/* Optional Preview Link & Screenshot */}
                      {reqItem.previewUrl || reqItem.attachmentUrl ? (
                        <div className="mt-4 grid gap-3 lg:grid-cols-2">
                          {reqItem.previewUrl ? (
                            <PreviewLinkCard url={reqItem.previewUrl} />
                          ) : null}
                          {reqItem.attachmentUrl ? (
                            <a
                              href={reqItem.attachmentUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="block overflow-hidden rounded-xl border border-white/12 bg-black"
                            >
                              <img
                                src={reqItem.attachmentUrl}
                                alt={`${reqItem.title} reference`}
                                loading="lazy"
                                className="max-h-48 w-full object-cover"
                              />
                            </a>
                          ) : null}
                        </div>
                      ) : null}

                      {/* Decision note if reviewed */}
                      {reqItem.reviewedBy ? (
                        <div className="mt-4 border-t border-white/10 pt-3 text-xs text-white/65">
                          <span className="font-semibold text-white/85">
                            {reqItem.status === 'approved' ? 'Approved' : 'Declined'} by{' '}
                            {reqItem.reviewedBy}
                          </span>
                          {reqItem.reviewedAt ? ` · ${formatDateTime(reqItem.reviewedAt)}` : ''}
                          {reqItem.decisionNote ? (
                            <p className="mt-1 text-white/75">{reqItem.decisionNote}</p>
                          ) : null}
                        </div>
                      ) : null}

                      {/* Developer / Founder Triage Controls */}
                      {canEditBoard && reqItem.status === 'pending' ? (
                        <div className="mt-4 border-t border-white/10 pt-4">
                          {isReviewing ? (
                            <div className="space-y-3 rounded-xl border border-white/12 bg-[#0B0B0F] p-4">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-white">
                                  {reviewDecision === 'approved'
                                    ? 'Approve & Send to Dev Board'
                                    : 'Decline Request'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setReviewingReqId(null)}
                                  aria-label="Cancel review"
                                  className="rounded p-1 text-white/50 hover:text-white"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              {reviewDecision === 'approved' ? (
                                <div className="grid gap-3 sm:grid-cols-2">
                                  <div>
                                    <label
                                      htmlFor={`rev-col-${reqItem.id}`}
                                      className="block text-[11px] font-medium text-white/70"
                                    >
                                      Initial Dev Board Column
                                    </label>
                                    <select
                                      id={`rev-col-${reqItem.id}`}
                                      value={reviewInitialStatus}
                                      onChange={(e) =>
                                        setReviewInitialStatus(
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
                                      htmlFor={`rev-ver-${reqItem.id}`}
                                      className="block text-[11px] font-medium text-white/70"
                                    >
                                      Target Version (Optional)
                                    </label>
                                    <input
                                      id={`rev-ver-${reqItem.id}`}
                                      aria-label="Target version"
                                      type="text"
                                      maxLength={32}
                                      value={reviewTargetVersion}
                                      onChange={(e) => setReviewTargetVersion(e.target.value)}
                                      placeholder="v2.5.0"
                                      className="mt-1 h-9 w-full rounded-lg border border-white/12 bg-[#141414] px-3 font-mono text-xs text-white placeholder:text-white/35"
                                    />
                                  </div>
                                </div>
                              ) : null}

                              <div>
                                <label
                                  htmlFor={`rev-note-${reqItem.id}`}
                                  className="block text-[11px] font-medium text-white/70"
                                >
                                  {reviewDecision === 'declined'
                                    ? 'Decline Reason (Required)'
                                    : 'Review Note (Optional)'}
                                </label>
                                <textarea
                                  id={`rev-note-${reqItem.id}`}
                                  aria-label={
                                    reviewDecision === 'declined'
                                      ? 'Decline reason'
                                      : 'Review note'
                                  }
                                  rows={2}
                                  value={reviewNote}
                                  onChange={(e) => setReviewNote(e.target.value)}
                                  placeholder={
                                    reviewDecision === 'declined'
                                      ? 'Explain why this will not be added right now...'
                                      : 'Optional note for the staff team...'
                                  }
                                  className="mt-1 w-full rounded-lg border border-white/12 bg-[#141414] px-3 py-2 text-xs text-white placeholder:text-white/35"
                                />
                              </div>

                              <div className="flex justify-end gap-2">
                                <GlassButton
                                  type="button"
                                  onClick={() => setReviewingReqId(null)}
                                  className="px-3 py-1.5 text-xs"
                                >
                                  Cancel
                                </GlassButton>
                                <LiquidButton
                                  type="button"
                                  disabled={submittingReview}
                                  onClick={() => void handleSubmitReview(reqItem.id)}
                                  className="px-3.5 py-1.5 text-xs"
                                >
                                  {submittingReview
                                    ? 'Saving...'
                                    : reviewDecision === 'approved'
                                      ? 'Confirm & Create Task'
                                      : 'Confirm Decline'}
                                </LiquidButton>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openReviewBox(reqItem, 'approved')}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Approve & Add to Dev Board</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openReviewBox(reqItem, 'declined')}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Decline</span>
                              </button>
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
        ) : (
          /* ====================== TAB 3: PUBLIC PLAYER IDEAS ====================== */
          <PlayerIdeasTab
            canEditBoard={canEditBoard}
            onOpenLinkedTask={(taskId) => {
              setTab('board');
              openTaskDrawer(taskId);
            }}
            onWorkspaceChanged={loadWorkspace}
          />
        )}
      </div>

      <TaskDetailDrawer
        open={drawerOpen}
        task={selectedTask}
        isCreating={creatingTask}
        canEditBoard={canEditBoard}
        onClose={() => {
          setDrawerOpen(false);
          setCreatingTask(false);
        }}
        onSaved={handleTaskSaved}
        onDeleted={handleTaskDeleted}
      />
    </PanelLayout>
  );
}
