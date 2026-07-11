// src/shared/stores/__tests__/panelStore.test.ts
// T25 — panelStore 单元测试 (≥3 tests)

import { describe, it, expect, beforeEach } from 'vitest';
import { usePanelStore } from '../panelStore';

const initialState = {
  activeSidebarTabByModule: {},
  activeBottomPanelTab: 'logs' as const,
  activeRightPanelTab: 'metadata' as const,
};

describe('panelStore', () => {
  beforeEach(() => {
    usePanelStore.setState(initialState);
  });

  it('默认 activeBottomPanelTab 为 logs', () => {
    expect(usePanelStore.getState().activeBottomPanelTab).toBe('logs');
  });

  it('setActiveBottomPanelTab 切换到 queue', () => {
    usePanelStore.getState().setActiveBottomPanelTab('queue');
    expect(usePanelStore.getState().activeBottomPanelTab).toBe('queue');
  });

  it('setActiveSidebarTab 记录模块的 Sidebar Tab', () => {
    usePanelStore.getState().setActiveSidebarTab('assets', 'filter');
    const state = usePanelStore.getState();
    expect(state.activeSidebarTabByModule['assets']).toBe('filter');
  });

  it('setActiveRightPanelTab 切换', () => {
    usePanelStore.getState().setActiveRightPanelTab('tags');
    expect(usePanelStore.getState().activeRightPanelTab).toBe('tags');
  });
});
