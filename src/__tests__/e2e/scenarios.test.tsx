// src/__tests__/e2e/scenarios.test.tsx
// T30 — E2E 场景（降级为 vitest + Testing Library 集成测试）
// 降级原因: e2e/playwright.config.ts 未配置 (见 e2e/README.md)

import { describe, it, expect, beforeEach } from 'vitest';
import { act } from '@testing-library/react';

import { __resetAppConfigForTest } from '@shared/stores/appConfigStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';


import type { ModuleDef } from '@shared/types/workbench';

function resetAllStores() {
  __resetAppConfigForTest();
  useWorkbenchStore.setState({
    root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
    activeLeafId: null,
    draggingTab: null,
    dropZone: null,
  });
  useModuleRegistryStore.setState({ modules: new Map() });
  localStorage.clear();
}

const assetsMod: ModuleDef = {
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: () => <div>Assets View</div>,
};
const aiMod: ModuleDef = {
  id: 'ai-services',
  name: 'AI服务',
  icon: 'Bot',
  order: 20,
  component: () => <div>AI View</div>,
};
const diagMod: ModuleDef = {
  id: 'diagnostic',
  name: '诊断',
  icon: 'Activity',
  order: 200,
  component: () => <div>Diagnostic View</div>,
};
const settingsMod: ModuleDef = {
  id: 'system-settings',
  name: '系统设置',
  icon: 'Settings',
  order: 999,
  component: () => null,
};

describe('T30 E2E 场景 (降级 vitest 集成测试)', () => {
  beforeEach(() => {
    resetAllStores();
    useModuleRegistryStore.getState().registerModule(assetsMod);
    useModuleRegistryStore.getState().registerModule(aiMod);
    useModuleRegistryStore.getState().registerModule(diagMod);
    useModuleRegistryStore.getState().registerModule(settingsMod);
  });

  // ─── E1: 拖拽 AI 服务 Tab → 资产管理 Tab 右侧 → 出现左右分屏 ───
  describe('E1: tab-dnd', () => {
    it('左右分屏：splitTab 后 workbenchStore.root 变为 split(row)', () => {
      // 1. 打开 AI 服务 Tab
      act(() => useWorkbenchStore.getState().openModule('ai-services'));
      // 2. 打开资产管理 Tab
      act(() => useWorkbenchStore.getState().openModule('assets'));

      // 初始：2 个 Tab 都在 initial leaf
      const before = useWorkbenchStore.getState();
      expect(before.root.type).toBe('leaf');
      if (before.root.type === 'leaf') {
        expect(before.root.tabs.length).toBe(2);
      }

      // 3. 模拟 splitTab(ai-services Tab, initial leaf, 'right')
      const rootState = useWorkbenchStore.getState().root;
      if (rootState.type !== 'leaf') throw new Error('expected leaf');
      const aiTabId = rootState.tabs[0].id;
      act(() => useWorkbenchStore.getState().splitTab(aiTabId, 'initial', 'right'));

      // 4. 验证分屏
      const after = useWorkbenchStore.getState();
      expect(after.root.type).toBe('split');
      if (after.root.type === 'split') {
        expect(after.root.direction).toBe('row');
        expect(after.root.children.length).toBe(2);
      }
    });
  });
});
