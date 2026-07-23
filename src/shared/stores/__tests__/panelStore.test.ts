// src/shared/stores/__tests__/panelStore.test.ts
// T25 — panelStore 单元测试 (≥3 tests)

import { describe, it, expect, beforeEach } from 'vitest';
import { usePanelStore } from '../panelStore';

const initialState = {
  activeSidebarTabByModule: {},
  activeBottomPanelTab: 'logs' as const,
  activeRightPanelTab: 'metadata' as const,
  selectedAsset: null as null,
  isDragging: false,
  bottomPanelExpanded: true,
  bottomPanelHeight: 280,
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

  // ── Phase 1.2-1.3: 新增字段测试 ──

  it('selectedAsset 默认 null', () => {
    expect(usePanelStore.getState().selectedAsset).toBeNull();
  });

  it('selectAsset 设置选中资产', () => {
    const asset = { id: 1, file_name: 'test.png', file_path: '/test.png', file_type: 'image' as const, is_favorite: false };
    usePanelStore.getState().selectAsset(asset);
    expect(usePanelStore.getState().selectedAsset).toEqual(asset);
  });

  it('clearSelection 清除选中资产', () => {
    const asset = { id: 1, file_name: 'test.png', file_path: '/test.png', file_type: 'image' as const, is_favorite: false };
    usePanelStore.getState().selectAsset(asset);
    usePanelStore.getState().clearSelection();
    expect(usePanelStore.getState().selectedAsset).toBeNull();
  });

  it('selectAsset(null) 等同于 clearSelection', () => {
    const asset = { id: 1, file_name: 'test.png', file_path: '/test.png', file_type: 'image' as const, is_favorite: false };
    usePanelStore.getState().selectAsset(asset);
    usePanelStore.getState().selectAsset(null);
    expect(usePanelStore.getState().selectedAsset).toBeNull();
  });

  it('isDragging 默认 false', () => {
    expect(usePanelStore.getState().isDragging).toBe(false);
  });

  it('setDragging 切换拖拽状态', () => {
    usePanelStore.getState().setDragging(true);
    expect(usePanelStore.getState().isDragging).toBe(true);
    usePanelStore.getState().setDragging(false);
    expect(usePanelStore.getState().isDragging).toBe(false);
  });

  it('bottomPanelExpanded 默认 true', () => {
    expect(usePanelStore.getState().bottomPanelExpanded).toBe(true);
  });

  it('toggleBottomPanel 切换展开状态', () => {
    usePanelStore.getState().toggleBottomPanel();
    expect(usePanelStore.getState().bottomPanelExpanded).toBe(false);
    usePanelStore.getState().toggleBottomPanel();
    expect(usePanelStore.getState().bottomPanelExpanded).toBe(true);
  });

  it('bottomPanelHeight 默认值', () => {
    expect(usePanelStore.getState().bottomPanelHeight).toBe(280);
  });

  it('setBottomPanelHeight clamp [120, 600]', () => {
    usePanelStore.getState().setBottomPanelHeight(300);
    expect(usePanelStore.getState().bottomPanelHeight).toBe(300);

    usePanelStore.getState().setBottomPanelHeight(50);
    expect(usePanelStore.getState().bottomPanelHeight).toBe(120); // clamped to min

    usePanelStore.getState().setBottomPanelHeight(800);
    expect(usePanelStore.getState().bottomPanelHeight).toBe(600); // clamped to max
  });
});
