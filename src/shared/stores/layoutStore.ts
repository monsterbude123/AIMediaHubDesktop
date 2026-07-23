// src/shared/stores/layoutStore.ts
// 布局几何状态 — 管理所有面板尺寸、折叠状态和响应式断点
// 与 contracts/store-contracts.md §1 对齐
// 重构: sidebarCollapsed→sidebarExpanded, bottomPanelOpen→bottomPanelExpanded, rightPanelOpen→rightPanelVisible
// 移除: bottomPanelTab, detailPanelTab | 合并: isMobile+isTablet→breakpoint

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export interface LayoutState {
  // ── MODIFIED（重命名/语义反转）──
  sidebarExpanded: boolean;
  bottomPanelExpanded: boolean;
  rightPanelVisible: boolean;

  // ── 保留 ──
  sidebarWidth: number;
  rightPanelWidth: number;
  bottomPanelHeight: number;

  // ── MODIFIED（合并枚举）──
  breakpoint: 'desktop' | 'tablet' | 'mobile';
  activeModuleId: string | null;
  commandPaletteOpen: boolean;

  // ── ADDED Actions ──
  activateModule: (moduleId: string) => void;
  openCommandPalette: () => void;
  setBreakpoint: (bp: 'desktop' | 'tablet' | 'mobile') => void;

  // ── 保留 Actions ──
  toggleSidebar: () => void;
  setSidebarWidth: (w: number) => void;
  setRightPanelWidth: (w: number) => void;
  toggleRightPanel: () => void;
  toggleBottomPanel: () => void;
  setBottomPanelHeight: (h: number) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      sidebarExpanded: true,
      bottomPanelExpanded: true,
      rightPanelVisible: true,
      sidebarWidth: 260,
      rightPanelWidth: 384,
      bottomPanelHeight: 200,
      breakpoint: 'desktop',
      activeModuleId: null,
      commandPaletteOpen: false,

      activateModule: (moduleId) =>
        set({ activeModuleId: moduleId, sidebarExpanded: true }),

      openCommandPalette: () => set({ commandPaletteOpen: true }),

      setBreakpoint: (bp) => set({ breakpoint: bp }),

      toggleSidebar: () => set((s) => ({ sidebarExpanded: !s.sidebarExpanded })),
      toggleBottomPanel: () => set((s) => ({ bottomPanelExpanded: !s.bottomPanelExpanded })),
      toggleRightPanel: () => set((s) => ({ rightPanelVisible: !s.rightPanelVisible })),

      setSidebarWidth: (w) => set({ sidebarWidth: clamp(w, 200, 400) }),
      setRightPanelWidth: (w) => set({ rightPanelWidth: clamp(w, 200, 400) }),
      setBottomPanelHeight: (h) => set({ bottomPanelHeight: clamp(h, 120, 600) }),
    }),
    {
      name: 'amh-layout',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        sidebarExpanded: state.sidebarExpanded,
        bottomPanelExpanded: state.bottomPanelExpanded,
        rightPanelVisible: state.rightPanelVisible,
        sidebarWidth: state.sidebarWidth,
        rightPanelWidth: state.rightPanelWidth,
        bottomPanelHeight: state.bottomPanelHeight,
        activeModuleId: state.activeModuleId,
      }),
      version: 3,
    },
  ),
);
