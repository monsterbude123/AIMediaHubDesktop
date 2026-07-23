// src/shared/stores/recentItemsStore.ts
// 最近打开资产列表 — store-contracts.md §6

import { create } from 'zustand';
import type { RecentItem } from '@shared/types/recentItem';

export interface RecentItemsState {
  items: RecentItem[];
  isLoading: boolean;
  error: Error | null;

  fetchRecent: () => Promise<void>;
  addItem: (item: RecentItem) => void;
  clearAll: () => void;
}

export const useRecentItemsStore = create<RecentItemsState>((set) => ({
  items: [],
  isLoading: false,
  error: null,

  fetchRecent: async () => {
    set({ isLoading: true, error: null });
    // ponytail: 无后端时保留现有 items（本地降级）| 触发条件: 接入后端后替换为真实 fetch | 添加日期: 2026-07-23
    set({ isLoading: false });
  },

  addItem: (item) =>
    set((state) => {
      const filtered = state.items.filter((i) => i.id !== item.id);
      return { items: [item, ...filtered] };
    }),

  clearAll: () => set({ items: [], isLoading: false, error: null }),
}));
