import { create } from 'zustand';
import { apiRequest } from '../lib/api';
import type { ReportDetail, ReportMessage, ReportSummary } from '../types/lumora';

interface ReportStoreState {
  reports: ReportSummary[];
  counts: { all: number; open: number; claimed: number; resolved: number };
  selectedId: number | null;
  detail: ReportDetail | null;
  bridgeConnected: boolean;
  wsConnected: boolean;
  playerCount: number;
  onlineStaffCount: number;
  statusFilter: 'all' | 'open' | 'claimed' | 'resolved';
  categoryFilter: string;
  searchQuery: string;
  loadingList: boolean;
  loadingDetail: boolean;
  sending: boolean;
  error: string | null;
  setStatusFilter: (status: 'all' | 'open' | 'claimed' | 'resolved') => void;
  setCategoryFilter: (category: string) => void;
  setSearchQuery: (q: string) => void;
  fetchReports: () => Promise<void>;
  selectReport: (id: number) => Promise<void>;
  sendReply: (reportId: number, message: string) => Promise<{ deliveredVia: string }>;
  updateStatus: (reportId: number, status: 'open' | 'claimed' | 'resolved') => Promise<void>;
  addNote: (reportId: number, scope: 'report' | 'player', note: string, playerId?: string) => Promise<void>;
  sendPlayerAction: (reportId: number, action: 'notify_player' | 'kick_player', identifier: string, message: string) => Promise<void>;
  connectRealtime: () => () => void;
}

export const useReportStore = create<ReportStoreState>((set, get) => ({
  reports: [],
  counts: { all: 0, open: 0, claimed: 0, resolved: 0 },
  selectedId: null,
  detail: null,
  bridgeConnected: false,
  wsConnected: false,
  playerCount: 0,
  onlineStaffCount: 0,
  statusFilter: 'all',
  categoryFilter: 'all',
  searchQuery: '',
  loadingList: false,
  loadingDetail: false,
  sending: false,
  error: null,

  setStatusFilter: (statusFilter) => {
    set({ statusFilter });
    void get().fetchReports();
  },

  setCategoryFilter: (categoryFilter) => {
    set({ categoryFilter });
    void get().fetchReports();
  },

  setSearchQuery: (searchQuery) => {
    set({ searchQuery });
  },

  fetchReports: async () => {
    const { statusFilter, categoryFilter, searchQuery } = get();
    set({ loadingList: true, error: null });
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());

      const data = await apiRequest<{
        reports: ReportSummary[];
        counts: { all: number; open: number; claimed: number; resolved: number };
        bridgeConnected: boolean;
      }>(`/api/reports?${params.toString()}`);

      set({
        reports: data.reports,
        counts: data.counts,
        bridgeConnected: data.bridgeConnected,
        loadingList: false,
      });
    } catch (err) {
      set({ error: (err as Error).message, loadingList: false });
    }
  },

  selectReport: async (id: number) => {
    set({ selectedId: id, loadingDetail: true, error: null });
    try {
      const data = await apiRequest<ReportDetail>(`/api/reports/${id}`);
      set({ detail: data, loadingDetail: false });
    } catch (err) {
      set({ error: (err as Error).message, loadingDetail: false });
    }
  },

  sendReply: async (reportId, message) => {
    set({ sending: true });
    try {
      const res = await apiRequest<{ deliveredVia: string; message?: ReportMessage }>(
        `/api/reports/${reportId}/reply`,
        {
          method: 'POST',
          body: JSON.stringify({ message }),
        }
      );
      set({ sending: false });
      await get().selectReport(reportId);
      await get().fetchReports();
      return { deliveredVia: res.deliveredVia };
    } catch (err) {
      set({ sending: false });
      throw err;
    }
  },

  updateStatus: async (reportId, status) => {
    set({ sending: true });
    try {
      await apiRequest(`/api/reports/${reportId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      set({ sending: false });
      await get().selectReport(reportId);
      await get().fetchReports();
    } catch (err) {
      set({ sending: false });
      throw err;
    }
  },

  addNote: async (reportId, scope, note, playerId) => {
    await apiRequest(`/api/reports/${reportId}/notes`, {
      method: 'POST',
      body: JSON.stringify({ scope, note, playerId }),
    });
    await get().selectReport(reportId);
  },

  sendPlayerAction: async (reportId, action, identifier, message) => {
    await apiRequest(`/api/reports/${reportId}/player-action`, {
      method: 'POST',
      body: JSON.stringify({ action, identifier, message }),
    });
  },

  connectRealtime: () => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/panel`;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let closedByCleanup = false;

    const connect = () => {
      if (closedByCleanup) return;
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        set({ wsConnected: true });
      };

      socket.onmessage = (evt) => {
        try {
          const payload = JSON.parse(String(evt.data || '{}')) as {
            event?: string;
            data?: Record<string, unknown>;
          };
          if (payload.event === 'bridge:status' && payload.data) {
            set({
              bridgeConnected: Boolean(payload.data.connected),
              playerCount: Number(payload.data.playerCount || 0),
              onlineStaffCount: Number(payload.data.onlineStaffCount || 0),
            });
          } else if (
            payload.event === 'report:created' ||
            payload.event === 'report:updated' ||
            payload.event === 'report:deleted'
          ) {
            void get().fetchReports();
            const currentId = get().selectedId;
            if (currentId && payload.event !== 'report:deleted') {
              void get().selectReport(currentId);
            }
          } else if (payload.event === 'report:message' && payload.data) {
            const msg = payload.data as unknown as ReportMessage;
            const current = get().detail;
            if (current && current.report.id === msg.reportId) {
              const exists = current.messages.some((m) => m.id === msg.id);
              if (!exists) {
                set({
                  detail: {
                    ...current,
                    messages: [...current.messages, msg],
                  },
                });
              }
            }
            void get().fetchReports();
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = () => {
        set({ wsConnected: false });
        if (!closedByCleanup) {
          reconnectTimer = window.setTimeout(connect, 4000);
        }
      };
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  },
}));
