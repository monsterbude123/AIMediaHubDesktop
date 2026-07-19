// src/shared/stores/layoutStore.ts
// 布局几何状态 — 管理所有面板尺寸、折叠状态和响应式断点
// 与 contracts/domain-models.md §4 (LayoutState) 对齐
// 扩展自原有 layoutStore，保留所有现有字段和行为

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export interface LayoutState {
  // === 保留现有字段 (向后兼容) ===
  /** Sidebar 是否折叠 */
  sidebarCollapsed: boolean;
  /** BottomPanel 是否展开 */
  bottomPanelOpen: boolean;
  /** BottomPanel Tab（保留向后兼容，主控逻辑已迁移到 panelStore） */
  bottomPanelTab: 'tasks' | 'progress' | 'logs' | 'output';
  /** DetailPanel Tab（保留向后兼容） */
  detailPanelTab: 'properties' | 'tags' | 'ai_meta';

  // === 新增: Sidebar 尺寸 ===
  /** Sidebar 宽度 (px)，默认 260，范围 [200, 400] */
  sidebarWidth: number;

  // === 新增: RightPanel ===
  /** RightPanel 宽度 (px)，默认 260，范围 [200, 400] */
  rightPanelWidth: number;
  /** RightPanel 是否打开 */
  rightPanelOpen: boolean;

  // === 新增: BottomPanel 高度 ===
  /** BottomPanel 高度 (px)，默认 200，范围 [120, 600] */
  bottomPanelHeight: number;

  // === 新增: 响应式 ===
  /** 视口宽度 < 768px */
  isMobile: boolean;
  /** 视口宽度 768px ~ 1023px */
  isTablet: boolean;

  // === 保留现有 Actions ===
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleBottomPanel: () => void;
  setBottomPanelTab: (tab: LayoutState['bottomPanelTab']) => void;
  setDetailPanelTab: (tab: LayoutState['detailPanelTab']) => void;

  // === 新增 Actions ===
  setSidebarWidth: (w: number) => void;
  setRightPanelWidth: (w: number) => void;
  toggleRightPanel: () => void;
  setBottomPanelHeight: (h: number) => void;
  setResponsive: (width: number) => void;
}

// Clamp 辅助
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
  // === 现有默认值 ===
  sidebarCollapsed: false,
  bottomPanelOpen: true,
  bottomPanelTab: 'tasks',
  detailPanelTab: 'properties',

  // === 新增默认值 ===
  sidebarWidth: 260,
  rightPanelWidth: 260,
  rightPanelOpen: false,
  bottomPanelHeight: 200,
  isMobile: false,
  isTablet: false,

  // === 现有 Actions ===
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  toggleBottomPanel: () => set((s) => ({ bottomPanelOpen: !s.bottomPanelOpen })),
  setBottomPanelTab: (tab) => set({ bottomPanelTab: tab }),
  setDetailPanelTab: (tab) => set({ detailPanelTab: tab }),

  // === 新增 Actions ===
  setSidebarWidth: (w) => set({ sidebarWidth: clamp(w, 200, 400) }),
  setRightPanelWidth: (w) => set({ rightPanelWidth: clamp(w, 200, 400) }),
  toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),
  setBottomPanelHeight: (h) => set({ bottomPanelHeight: clamp(h, 120, 600) }),

  setResponsive: (width) =>
    set({
      isMobile: width < 768,
      isTablet: width >= 768 && width < 1024,
    }),
    }),
    {
      name: 'amh-layout',
      storage: createJSONStorage(() => localStorage),
      // 排除响应式断点（isMobile/isTablet 由视口实时计算，不持久化）
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        bottomPanelOpen: state.bottomPanelOpen,
        bottomPanelTab: state.bottomPanelTab,
        detailPanelTab: state.detailPanelTab,
        sidebarWidth: state.sidebarWidth,
        rightPanelWidth: state.rightPanelWidth,
        rightPanelOpen: state.rightPanelOpen,
        bottomPanelHeight: state.bottomPanelHeight,
      }),
      version: 1,
    },
  ),
);
