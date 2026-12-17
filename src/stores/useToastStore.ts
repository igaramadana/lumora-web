import { create } from 'zustand';

export interface ToastItem {
  id: string;
  tone: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

interface ToastState {
  items: ToastItem[];
  push: (toast: Omit<ToastItem, 'id'>) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastState>((set, get) => ({
  items: [],
  push: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set({ items: [...get().items, { ...toast, id }] });
    window.setTimeout(() => {
      set({ items: get().items.filter((t) => t.id !== id) });
    }, 4500);
  },
  dismiss: (id) => {
    set({ items: get().items.filter((t) => t.id !== id) });
  },
}));
