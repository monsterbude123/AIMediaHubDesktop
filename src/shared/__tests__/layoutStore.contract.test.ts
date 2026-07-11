/**
 * 契约测试: layoutStore
 *
 * 对应 frontend-contracts.md §4.1 + contract-test-skeleton.md §5.2
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useLayoutStore } from '../stores/layoutStore';

describe('layoutStore — Contract Tests', () => {
  beforeEach(() => {
    // 重置 store 到初始状态
    useLayoutStore.setState({
      sidebarCollapsed: false,
      bottomPanelOpen: true,
      bottomPanelTab: 'tasks',
      detailPanelTab: 'properties',
    });
  });

  it('初始状态 sidebarCollapsed = false, bottomPanelOpen = true', () => {
    const state = useLayoutStore.getState();
    expect(state.sidebarCollapsed).toBe(false);
    expect(state.bottomPanelOpen).toBe(true);
    expect(state.bottomPanelTab).toBe('tasks');
    expect(state.detailPanelTab).toBe('properties');
  });

  it('toggleSidebar 切换 sidebarCollapsed', () => {
    const store = useLayoutStore.getState();
    store.toggleSidebar();
    expect(useLayoutStore.getState().sidebarCollapsed).toBe(true);

    store.toggleSidebar();
    expect(useLayoutStore.getState().sidebarCollapsed).toBe(false);
  });

  it('toggleBottomPanel 切换 bottomPanelOpen', () => {
    const store = useLayoutStore.getState();
    store.toggleBottomPanel();
    expect(useLayoutStore.getState().bottomPanelOpen).toBe(false);

    store.toggleBottomPanel();
    expect(useLayoutStore.getState().bottomPanelOpen).toBe(true);
  });

  it('setBottomPanelTab 切换底部面板 Tab', () => {
    const store = useLayoutStore.getState();
    store.setBottomPanelTab('logs');
    expect(useLayoutStore.getState().bottomPanelTab).toBe('logs');
  });
});
