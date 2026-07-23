// src/shared/stores/panelStore.ts
// 面板 Tab 状态 — 管理 Sidebar/BottomPanel/RightPanel 内部 Tab 切换
// 与 contracts/domain-models.md §5 (PanelState) 对齐

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { BottomPanelTab, RightPanelTab } from '@shared/types/workbench';
import type { AssetSummary } from '@shared/types/asset';

export interface PanelState {
  /** 各模块在 Sidebar 中当前活跃的 sidebarTabId，key=moduleId */
  activeSidebarTabByModule: Record<string, string>;

  /** BottomPanel 当前活跃 Tab */
  activeBottomPanelTab: BottomPanelTab;

  /** RightPanel 当前活跃 Tab */
  activeRightPanelTab: RightPanelTab;

  /** 当前选中的资产 */
  selectedAsset: AssetSummary | null;

  /** 是否正在拖拽 */
  isDragging: boolean;

  /** BottomPanel 是否展开 */
  bottomPanelExpanded: boolean;

  /** BottomPanel 高度 (clamped [120, 600]) */
  bottomPanelHeight: number;

  // === Actions ===
  setActiveSidebarTab: (moduleId: string, tabId: string) => void;
  setActiveBottomPanelTab: (tab: BottomPanelTab) => void;
  setActiveRightPanelTab: (tab: RightPanelTab) => void;
  selectAsset: (asset: AssetSummary | null) => void;
  clearSelection: () => void;
  toggleBottomPanel: () => void;
  setBottomPanelHeight: (h: number) => void;
  setDragging: (dragging: boolean) => void;
}

export const usePanelStore = create<PanelState>()(
  persist(
    (set) => ({
  activeSidebarTabByModule: {},
  activeBottomPanelTab: 'logs',
  activeRightPanelTab: 'metadata',
  selectedAsset: null,
  isDragging: false,
  bottomPanelExpanded: true,
  bottomPanelHeight: 280,

  setActiveSidebarTab: (moduleId, tabId) =>
    set((state) => ({
      activeSidebarTabByModule: {
        ...state.activeSidebarTabByModule,
        [moduleId]: tabId,
      },
    })),

  setActiveBottomPanelTab: (tab) => set({ activeBottomPanelTab: tab }),

  setActiveRightPanelTab: (tab) => set({ activeRightPanelTab: tab }),

  selectAsset: (asset) => set({ selectedAsset: asset }),
  clearSelection: () => set({ selectedAsset: null }),
  toggleBottomPanel: () => set((state) => ({ bottomPanelExpanded: !state.bottomPanelExpanded })),
  setBottomPanelHeight: (h) => set({ bottomPanelHeight: Math.max(120, Math.min(600, h)) }),
  setDragging: (dragging) => set({ isDragging: dragging }),
    }),
    {
      name: 'amh-panel',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        activeSidebarTabByModule: state.activeSidebarTabByModule,
        activeBottomPanelTab: state.activeBottomPanelTab,
        activeRightPanelTab: state.activeRightPanelTab,
        bottomPanelExpanded: state.bottomPanelExpanded,
        bottomPanelHeight: state.bottomPanelHeight,
      }),
      version: 1,
    },
  ),
);
