// src/shared/stores/pluginStore.ts
// 插件状态管理

import { create } from 'zustand';
import type { PluginInfo } from '../types/plugin';

interface PluginState {
  plugins: PluginInfo[];
  loading: boolean;
  error: string | null;

  // Actions
  setPlugins: (plugins: PluginInfo[]) => void;
  updatePlugin: (id: string, updates: Partial<PluginInfo>) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  getPluginById: (id: string) => PluginInfo | undefined;
}

export const usePluginStore = create<PluginState>((set, get) => ({
  plugins: [],
  loading: false,
  error: null,

  setPlugins: (plugins) => set({ plugins }),

  updatePlugin: (id, updates) =>
    set((state) => ({
      plugins: state.plugins.map((p) =>
        p.id === id ? { ...p, ...updates } : p,
      ),
    })),

  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error }),

  getPluginById: (id) => get().plugins.find((p) => p.id === id),
}));

// === Selectors（精确订阅，避免交叉重渲染） ===

export const selectEnabledPlugins = (state: PluginState): PluginInfo[] =>
  state.plugins.filter((p) => p.enabled && p.status === 'enabled');

export const selectSidebarMenuItems = (
  state: PluginState,
): Array<{ id: string; label: string; icon: string; order: number; route: string }> =>
  state.plugins
    .filter((p) => p.enabled && p.status === 'enabled')
    .map((p) => ({
      id: p.id,
      label: p.ui_contributions?.sidebar_menu?.label ?? p.name,
      icon: p.ui_contributions?.sidebar_menu?.icon ?? 'box',
      order: p.ui_contributions?.sidebar_menu?.order ?? 999,
      route: `/plugins/${p.id}`,
    }))
    .sort((a, b) => a.order - b.order);
