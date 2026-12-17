import { create } from 'zustand';
import { apiRequest } from '../lib/api';
import type { AuthSessionItem, AuthUser, StaffRole } from '../types/lumora';

interface AuthState {
  user: AuthUser | null;
  initialized: boolean;
  loading: boolean;
  discordOAuthConfigured: boolean;
  devAuthEnabled: boolean;
  sessions: AuthSessionItem[];
  fetchMe: () => Promise<void>;
  fetchConfig: () => Promise<void>;
  fetchSessions: () => Promise<void>;
  revokeSession: (id: number) => Promise<void>;
  devLogin: (payload: {
    discordId?: string;
    previewRole?: StaffRole;
    displayName?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  initialized: false,
  loading: false,
  discordOAuthConfigured: false,
  devAuthEnabled: false,
  sessions: [],

  fetchMe: async () => {
    set({ loading: true });
    try {
      const data = await apiRequest<{ user: AuthUser | null }>('/api/auth/me');
      set({ user: data.user, initialized: true, loading: false });
    } catch {
      set({ user: null, initialized: true, loading: false });
    }
  },

  fetchConfig: async () => {
    try {
      const data = await apiRequest<{
        discordOAuthConfigured: boolean;
        devAuthEnabled: boolean;
      }>('/api/auth/config');
      set({
        discordOAuthConfigured: data.discordOAuthConfigured,
        devAuthEnabled: data.devAuthEnabled,
      });
    } catch {
      // keep defaults
    }
  },

  fetchSessions: async () => {
    const data = await apiRequest<{ sessions: AuthSessionItem[] }>('/api/auth/sessions');
    set({ sessions: data.sessions });
  },

  revokeSession: async (id: number) => {
    await apiRequest(`/api/auth/sessions/${id}`, { method: 'DELETE' });
    set({ sessions: get().sessions.filter((s) => s.id !== id) });
  },

  devLogin: async (payload) => {
    set({ loading: true });
    try {
      const data = await apiRequest<{ user: AuthUser }>('/api/auth/dev-login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      set({ user: data.user, initialized: true, loading: false });
    } catch (err) {
      set({ loading: false });
      throw err;
    }
  },

  logout: async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    set({ user: null, sessions: [] });
  },
}));
