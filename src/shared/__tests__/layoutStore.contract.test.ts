/**
 * 契约测试: layoutStore
 * 对齐 contracts/store-contracts.md §1
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useLayoutStore } from '../stores/layoutStore';

describe('layoutStore — Contract Tests', () => {
  beforeEach(() => {
    useLayoutStore.setState({
      sidebarExpanded: true,
      bottomPanelExpanded: false,
      rightPanelVisible: false,
      breakpoint: 'desktop',
      activeModuleId: null,
      commandPaletteOpen: false,
    });
  });

  it('初始状态 sidebarExpanded=true, bottomPanelExpanded=false, rightPanelVisible=false', () => {
    const state = useLayoutStore.getState();
    expect(state.sidebarExpanded).toBe(true);
    expect(state.bottomPanelExpanded).toBe(false);
    expect(state.rightPanelVisible).toBe(false);
    expect(state.breakpoint).toBe('desktop');
  });

  it('toggleSidebar 切换 sidebarExpanded', () => {
    const store = useLayoutStore.getState();
    store.toggleSidebar();
    expect(useLayoutStore.getState().sidebarExpanded).toBe(false);

    store.toggleSidebar();
    expect(useLayoutStore.getState().sidebarExpanded).toBe(true);
  });

  it('toggleBottomPanel 切换 bottomPanelExpanded', () => {
    const store = useLayoutStore.getState();
    store.toggleBottomPanel();
    expect(useLayoutStore.getState().bottomPanelExpanded).toBe(true);

    store.toggleBottomPanel();
    expect(useLayoutStore.getState().bottomPanelExpanded).toBe(false);
  });

  it('toggleRightPanel 切换 rightPanelVisible', () => {
    const store = useLayoutStore.getState();
    store.toggleRightPanel();
    expect(useLayoutStore.getState().rightPanelVisible).toBe(true);
  });

  it('activateModule 设置 activeModuleId 并展开 sidebar', () => {
    useLayoutStore.setState({ sidebarExpanded: false });
    const store = useLayoutStore.getState();
    store.activateModule('assets');
    expect(useLayoutStore.getState().activeModuleId).toBe('assets');
    expect(useLayoutStore.getState().sidebarExpanded).toBe(true);
  });

  it('setBreakpoint 更新 breakpoint', () => {
    const store = useLayoutStore.getState();
    store.setBreakpoint('mobile');
    expect(useLayoutStore.getState().breakpoint).toBe('mobile');
  });

  it('openCommandPalette 设置 commandPaletteOpen=true', () => {
    const store = useLayoutStore.getState();
    store.openCommandPalette();
    expect(useLayoutStore.getState().commandPaletteOpen).toBe(true);
  });

  it('setSidebarWidth 限制在 200-400 范围', () => {
    const store = useLayoutStore.getState();
    store.setSidebarWidth(150);
    expect(useLayoutStore.getState().sidebarWidth).toBe(200); // clamped to min
    store.setSidebarWidth(500);
    expect(useLayoutStore.getState().sidebarWidth).toBe(400); // clamped to max
    store.setSidebarWidth(300);
    expect(useLayoutStore.getState().sidebarWidth).toBe(300);
  });
});
