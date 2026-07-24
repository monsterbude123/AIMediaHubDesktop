// src/shared/stores/__tests__/layoutStore.test.ts
// F.10 — layoutStore 重构后测试: 重命名字段 + activateModule + breakpoint 枚举

import { describe, it, expect, beforeEach } from 'vitest';
import { useLayoutStore } from '../layoutStore';

const initialState = {
  sidebarExpanded: true,
  bottomPanelExpanded: true,
  rightPanelVisible: true,
  sidebarWidth: 260,
  rightPanelWidth: 384,
  bottomPanelHeight: 200,
  breakpoint: 'desktop' as const,
  commandPaletteOpen: false,
};

describe('layoutStore (refactored)', () => {
  beforeEach(() => {
    useLayoutStore.setState(initialState as any);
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

  it('toggleSidebar 切换 sidebarExpanded', () => {
    const store = useLayoutStore.getState();
    expect(store.sidebarExpanded).toBe(true);
    store.toggleSidebar();
    expect(useLayoutStore.getState().sidebarExpanded).toBe(false);
    useLayoutStore.getState().toggleSidebar();
    expect(useLayoutStore.getState().sidebarExpanded).toBe(true);
  });

  it('toggleBottomPanel 切换 bottomPanelExpanded', () => {
    const store = useLayoutStore.getState();
    expect(store.bottomPanelExpanded).toBe(true);
    store.toggleBottomPanel();
    expect(useLayoutStore.getState().bottomPanelExpanded).toBe(false);
  });

  it('toggleRightPanel 切换 rightPanelVisible', () => {
    const store = useLayoutStore.getState();
    expect(store.rightPanelVisible).toBe(true);
    store.toggleRightPanel();
    expect(useLayoutStore.getState().rightPanelVisible).toBe(false);
  });

  it('setBreakpoint 设置 breakpoint 枚举', () => {
    useLayoutStore.getState().setBreakpoint('mobile');
    expect(useLayoutStore.getState().breakpoint).toBe('mobile');
    useLayoutStore.getState().setBreakpoint('tablet');
    expect(useLayoutStore.getState().breakpoint).toBe('tablet');
    useLayoutStore.getState().setBreakpoint('desktop');
    expect(useLayoutStore.getState().breakpoint).toBe('desktop');
  });

  it('activateModule 设置 activeModuleId 并打开 sidebar', () => {
    useLayoutStore.setState({ sidebarExpanded: false } as any);
    useLayoutStore.getState().activateModule('assets');
    const state = useLayoutStore.getState();
    expect(state.activeModuleId).toBe('assets');
    // activateModule 应该展开 sidebar（如果之前折叠）
    expect(state.sidebarExpanded).toBe(true);
  });

  it('openCommandPalette 设置 commandPaletteOpen=true', () => {
    useLayoutStore.getState().openCommandPalette();
    expect(useLayoutStore.getState().commandPaletteOpen).toBe(true);
  });

  it('旧字段已移除: bottomPanelTab/detailPanelTab', () => {
    const state = useLayoutStore.getState() as any;
    expect(state.bottomPanelTab).toBeUndefined();
    expect(state.detailPanelTab).toBeUndefined();
    expect(state.setBottomPanelTab).toBeUndefined();
    expect(state.setDetailPanelTab).toBeUndefined();
  });
});
