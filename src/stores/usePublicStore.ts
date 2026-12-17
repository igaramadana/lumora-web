import { create } from 'zustand';
import { apiRequest } from '../lib/api';
import type {
  DonationVehicle,
  LandingCmsData,
  LiveServerStatus,
  PublicLeaderboardsData,
} from '../types/lumora';

interface PublicState {
  cms: LandingCmsData | null;
  server: LiveServerStatus | null;
  featuredVehicles: DonationVehicle[];
  vehicles: DonationVehicle[];
  leaderboards: PublicLeaderboardsData | null;
  paymentInfo: LandingCmsData['donationPayment'] | null;
  loadingLanding: boolean;
  loadingVehicles: boolean;
  loadingLeaderboards: boolean;
  error: string | null;
  fetchLanding: () => Promise<void>;
  fetchLeaderboards: () => Promise<void>;
  fetchVehicles: (category?: string, query?: string) => Promise<void>;
}

export const usePublicStore = create<PublicState>((set) => ({
  cms: null,
  server: null,
  featuredVehicles: [],
  vehicles: [],
  leaderboards: null,
  paymentInfo: null,
  loadingLanding: false,
  loadingVehicles: false,
  loadingLeaderboards: false,
  error: null,

  fetchLanding: async () => {
    set({ loadingLanding: true, error: null });
    try {
      const data = await apiRequest<{
        cms: LandingCmsData;
        server: LiveServerStatus;
        featuredVehicles: DonationVehicle[];
      }>('/api/public/landing');
      set({
        cms: data.cms,
        server: data.server,
        featuredVehicles: data.featuredVehicles,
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
      const data = await apiRequest<PublicLeaderboardsData>('/api/public/leaderboards?limit=10');
      set({ leaderboards: data, loadingLeaderboards: false });
    } catch {
      set({ loadingLeaderboards: false });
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
