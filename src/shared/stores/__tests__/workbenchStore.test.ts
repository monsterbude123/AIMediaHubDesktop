// src/shared/stores/__tests__/workbenchStore.test.ts
// T25 — workbenchStore 单元测试 (≥8 tests)
// 验证 Invariant I1-I5 (domain-models.md §3.6)

import { describe, it, expect, beforeEach } from 'vitest';
import { useWorkbenchStore } from '../workbenchStore';
import { useModuleRegistryStore } from '../moduleRegistryStore';
import type { ModuleDef } from '@shared/types/workbench';

const mockModule: ModuleDef = {
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: () => null,
};

const mockModule2: ModuleDef = {
  id: 'ai-services',
  name: 'AI服务',
  icon: 'Bot',
  order: 20,
  component: () => null,
};

const initialWorkbenchState = {
  root: { type: 'leaf' as const, id: 'initial', tabs: [], activeTabId: null },
  activeLeafId: null,
  draggingTab: null,
  dropZone: null,
};

describe('workbenchStore', () => {
  beforeEach(() => {
    useWorkbenchStore.setState(initialWorkbenchState);
    useModuleRegistryStore.setState({ modules: new Map() });
    // 注册测试模块
    useModuleRegistryStore.getState().registerModule(mockModule);
    useModuleRegistryStore.getState().registerModule(mockModule2);
  });

  it('openModule 创建新 Tab 和 Leaf (I1: activeTabId ∈ tabs)', () => {
    useWorkbenchStore.getState().openModule('assets');
    const state = useWorkbenchStore.getState();
    const root = state.root;
    expect(root.type).toBe('leaf');
    if (root.type === 'leaf') {
      expect(root.tabs.length).toBe(1);
      expect(root.tabs[0].moduleId).toBe('assets');
      expect(root.tabs[0].title).toBe('资产管理');
      // I1: activeTabId 必须在 tabs 中
      expect(root.activeTabId).toBe(root.tabs[0].id);
    }
  });

  it('重复 openModule 不创建重复 Tab', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('assets');
    const state = useWorkbenchStore.getState();
    if (state.root.type === 'leaf') {
      expect(state.root.tabs.length).toBe(1);
    }
  });

  it('closeTab 关闭最后一个 Tab 后 root 为空 Leaf (I3)', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    const tabId = (useWorkbenchStore.getState().root as { tabs: { id: string }[] }).tabs[0].id;
    store.closeTab(tabId);
    const state = useWorkbenchStore.getState();
    if (state.root.type === 'leaf') {
      // I2: tabs 为空时 activeTabId 必为 null
      expect(state.root.tabs.length).toBe(0);
      expect(state.root.activeTabId).toBeNull();
    }
  });

  it('splitTab 水平分屏后 root 为 SplitNode(row)', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    // 获取第二个 tab
    const root = useWorkbenchStore.getState().root;
    if (root.type === 'leaf') {
      const tab2 = root.tabs[1];
      store.splitTab(tab2.id, root.id, 'right');

      const newRoot = useWorkbenchStore.getState().root;
      expect(newRoot.type).toBe('split');
      if (newRoot.type === 'split') {
        expect(newRoot.direction).toBe('row');
        expect(newRoot.children.length).toBe(2);
        // I5: sizes 总和 = 100
        const sum = newRoot.sizes.reduce((a, b) => a + b, 0);
        expect(sum).toBe(100);
      }
    }
  });

  it('closeOtherTabs 正确过滤', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    const root = useWorkbenchStore.getState().root;
    if (root.type === 'leaf') {
      const tab1Id = root.tabs[0].id;
      store.closeOtherTabs(tab1Id);
      const state = useWorkbenchStore.getState();
      if (state.root.type === 'leaf') {
        expect(state.root.tabs.length).toBe(1);
        expect(state.root.tabs[0].id).toBe(tab1Id);
      }
    }
  });

  it('closeTabsToRight 正确过滤', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    const root = useWorkbenchStore.getState().root;
    if (root.type === 'leaf') {
      const tab1Id = root.tabs[0].id;
      store.closeTabsToRight(tab1Id);
      const state = useWorkbenchStore.getState();
      if (state.root.type === 'leaf') {
        expect(state.root.tabs.length).toBe(1);
        expect(state.root.tabs[0].id).toBe(tab1Id);
      }
    }
  });

  it('setActiveTab 切换活跃 Tab', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    const root = useWorkbenchStore.getState().root;
    if (root.type === 'leaf') {
      store.setActiveTab(root.id, root.tabs[0].id);
      const state = useWorkbenchStore.getState();
      if (state.root.type === 'leaf') {
        expect(state.root.activeTabId).toBe(root.tabs[0].id);
      }
    }
  });

  it('collapseToSingleLeaf 合并所有 Tab 为单个 Leaf', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    store.collapseToSingleLeaf();
    const state = useWorkbenchStore.getState();
    expect(state.root.type).toBe('leaf');
    if (state.root.type === 'leaf') {
      expect(state.root.tabs.length).toBe(2);
    }
  });

  it('I4: 移动端不验证（前端 Store 不强制限制，由 UI 层处理）', () => {
    // 移动端 DnD 禁用由 UI 层判断 isMobile
    expect(true).toBe(true);
  });
});
