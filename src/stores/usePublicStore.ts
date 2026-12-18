import { create } from 'zustand';
import { apiRequest } from '../lib/api';
import type {
  DonationVehicle,
  LandingCmsData,
  LiveServerStatus,
  PlayerIdeaItem,
  PublicLeaderboardsData,
  PublicPatchNotesResponse,
} from '../types/lumora';

interface PublicState {
  cms: LandingCmsData | null;
  server: LiveServerStatus | null;
  featuredVehicles: DonationVehicle[];
  topIdeas: PlayerIdeaItem[];
  totalIdeasCount: number;
  vehicles: DonationVehicle[];
  leaderboards: PublicLeaderboardsData | null;
  patchNotes: PublicPatchNotesResponse | null;
  paymentInfo: LandingCmsData['donationPayment'] | null;
  loadingLanding: boolean;
  loadingVehicles: boolean;
  loadingLeaderboards: boolean;
  loadingPatchNotes: boolean;
  patchNotesError: string | null;
  error: string | null;
  fetchLanding: () => Promise<void>;
  fetchLeaderboards: () => Promise<void>;
  fetchPatchNotes: (category?: string, query?: string) => Promise<void>;
  fetchVehicles: (category?: string, query?: string) => Promise<void>;
}

export const usePublicStore = create<PublicState>((set) => ({
  cms: null,
  server: null,
  featuredVehicles: [],
  topIdeas: [],
  totalIdeasCount: 0,
  vehicles: [],
  leaderboards: null,
  patchNotes: null,
  paymentInfo: null,
  loadingLanding: false,
  loadingVehicles: false,
  loadingLeaderboards: false,
  loadingPatchNotes: false,
  patchNotesError: null,
  error: null,

  fetchLanding: async () => {
    set({ loadingLanding: true, error: null });
    try {
      const data = await apiRequest<{
        cms: LandingCmsData;
        server: LiveServerStatus;
        featuredVehicles: DonationVehicle[];
        topIdeas?: PlayerIdeaItem[];
        totalIdeasCount?: number;
      }>('/api/public/landing');
      set({
        cms: data.cms,
        server: data.server,
        featuredVehicles: data.featuredVehicles,
        topIdeas: data.topIdeas || [],
        totalIdeasCount: data.totalIdeasCount || 0,
        paymentInfo: data.cms.donationPayment,
        loadingLanding: false,
      });
    } catch (err) {
      set({ error: (err as Error).message, loadingLanding: false });
    }
  },

  fetchLeaderboards: async () => {
    set({ loadingLeaderboards: true });
    try {
      const data = await apiRequest<PublicLeaderboardsData>('/api/public/leaderboards?limit=25');
      set({ leaderboards: data, loadingLeaderboards: false });
    } catch {
      set({ loadingLeaderboards: false });
    }
  },

  fetchPatchNotes: async (category = 'all', query = '') => {
    set({ loadingPatchNotes: true, patchNotesError: null });
    try {
      const params = new URLSearchParams();
      if (category && category !== 'all') params.set('category', category);
      if (query.trim()) params.set('q', query.trim());
      const qs = params.toString();
      const data = await apiRequest<PublicPatchNotesResponse>(
        qs ? `/api/public/patch-notes?${qs}` : '/api/public/patch-notes'
      );
      set({ patchNotes: data, loadingPatchNotes: false });
    } catch (err) {
      set({
        patchNotesError: (err as Error).message || 'Failed to load patch notes.',
        loadingPatchNotes: false,
      });
    }
  },

  fetchVehicles: async (category = 'all', query = '') => {
    set({ loadingVehicles: true, error: null });
    try {
      const params = new URLSearchParams();
      if (category && category !== 'all') params.set('category', category);
      if (query.trim()) params.set('q', query.trim());
      const data = await apiRequest<{
        vehicles: DonationVehicle[];
        paymentInfo: LandingCmsData['donationPayment'];
      }>(`/api/public/vehicles?${params.toString()}`);
      set({
        vehicles: data.vehicles,
        paymentInfo: data.paymentInfo,
        loadingVehicles: false,
      });
    } catch (err) {
      set({ error: (err as Error).message, loadingVehicles: false });
    }
  },
}));
