// src/shared/stores/__tests__/layoutStore.test.ts
// T25 — layoutStore 单元测试 (≥4 tests)
// pitfalls.md §3.3: beforeEach 重置

import { describe, it, expect, beforeEach } from 'vitest';
import { useLayoutStore } from '../layoutStore';

const initialState = {
  sidebarCollapsed: false,
  bottomPanelOpen: true,
  bottomPanelTab: 'tasks' as const,
  detailPanelTab: 'properties' as const,
  sidebarWidth: 260,
  rightPanelWidth: 260,
  rightPanelOpen: false,
  bottomPanelHeight: 200,
  isMobile: false,
  isTablet: false,
};

describe('layoutStore', () => {
  beforeEach(() => {
    useLayoutStore.setState(initialState);
  });

  it('setSidebarWidth clamp 到 [200, 400]', () => {
    const store = useLayoutStore.getState();
    store.setSidebarWidth(500);
    expect(useLayoutStore.getState().sidebarWidth).toBe(400);
    store.setSidebarWidth(100);
    expect(useLayoutStore.getState().sidebarWidth).toBe(200);
    store.setSidebarWidth(300);
    expect(useLayoutStore.getState().sidebarWidth).toBe(300);
  });

  it('setResponsive(700) 正确设置 isMobile=true, isTablet=false', () => {
    useLayoutStore.getState().setResponsive(700);
    const state = useLayoutStore.getState();
    expect(state.isMobile).toBe(true);
    expect(state.isTablet).toBe(false);
  });

  it('setResponsive(900) 正确设置 isTablet=true', () => {
    useLayoutStore.getState().setResponsive(900);
    const state = useLayoutStore.getState();
    expect(state.isMobile).toBe(false);
    expect(state.isTablet).toBe(true);
  });

  it('setResponsive(1200) 桌面端', () => {
    useLayoutStore.getState().setResponsive(1200);
    const state = useLayoutStore.getState();
    expect(state.isMobile).toBe(false);
    expect(state.isTablet).toBe(false);
  });

  it('toggleSidebar 切换 sidebarCollapsed', () => {
    const store = useLayoutStore.getState();
    expect(store.sidebarCollapsed).toBe(false);
    store.toggleSidebar();
    expect(useLayoutStore.getState().sidebarCollapsed).toBe(true);
    useLayoutStore.getState().toggleSidebar();
    expect(useLayoutStore.getState().sidebarCollapsed).toBe(false);
  });

  it('toggleBottomPanel 切换 bottomPanelOpen', () => {
    const store = useLayoutStore.getState();
    expect(store.bottomPanelOpen).toBe(true);
    store.toggleBottomPanel();
    expect(useLayoutStore.getState().bottomPanelOpen).toBe(false);
  });

  it('toggleRightPanel 切换 rightPanelOpen', () => {
    const store = useLayoutStore.getState();
    expect(store.rightPanelOpen).toBe(false);
    store.toggleRightPanel();
    expect(useLayoutStore.getState().rightPanelOpen).toBe(true);
  });
});
