// src/shared/stores/panelStore.ts
// 面板 Tab 状态 — 管理 Sidebar/BottomPanel/RightPanel 内部 Tab 切换
// 与 contracts/domain-models.md §5 (PanelState) 对齐

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { BottomPanelTab, RightPanelTab } from '@shared/types/workbench';

export interface PanelState {
  /** 各模块在 Sidebar 中当前活跃的 sidebarTabId，key=moduleId */
  activeSidebarTabByModule: Record<string, string>;

  /** BottomPanel 当前活跃 Tab */
  activeBottomPanelTab: BottomPanelTab;

  /** RightPanel 当前活跃 Tab */
  activeRightPanelTab: RightPanelTab;

  // === Actions ===
  setActiveSidebarTab: (moduleId: string, tabId: string) => void;
  setActiveBottomPanelTab: (tab: BottomPanelTab) => void;
  setActiveRightPanelTab: (tab: RightPanelTab) => void;
}

export const usePanelStore = create<PanelState>()(
  persist(
    (set) => ({
  activeSidebarTabByModule: {},
  activeBottomPanelTab: 'logs',
  activeRightPanelTab: 'metadata',

  setActiveSidebarTab: (moduleId, tabId) =>
    set((state) => ({
      activeSidebarTabByModule: {
        ...state.activeSidebarTabByModule,
        [moduleId]: tabId,
      },
    })),

  setActiveBottomPanelTab: (tab) => set({ activeBottomPanelTab: tab }),

  setActiveRightPanelTab: (tab) => set({ activeRightPanelTab: tab }),
    }),
    {
      name: 'amh-panel',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        activeSidebarTabByModule: state.activeSidebarTabByModule,
        activeBottomPanelTab: state.activeBottomPanelTab,
        activeRightPanelTab: state.activeRightPanelTab,
      }),
      version: 1,
    },
  ),
);
