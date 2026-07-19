// src/shared/stores/__tests__/workbenchStore.persist.test.ts
// Workbench tab 状态持久化测试 (TDD 🔴RED 阶段)
//
// 验证 workbenchStore 通过 zustand persist 中间件将 root/activeLeafId/leafStates
// 持久化到 localStorage 'amh-workbench'，并在刷新后恢复。
//
// 排除字段：
//   - draggingTab: 拖拽中状态，刷新后无意义
//   - dropZone: 拖拽落点状态，刷新后无意义
//   - actions: zustand persist 默认不持久化函数

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { SplitNode } from '@shared/types/workbench';

const STORAGE_KEY = 'amh-workbench';

/** 等待 microtask + 持久化写入完成 */
async function flushPersist(): Promise<void> {
  await new Promise((r) => setTimeout(r, 10));
}

describe('useWorkbenchStore (persist)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('persist key 使用 amh-workbench + version = 1', async () => {
    const { useWorkbenchStore } = await import('../workbenchStore');
    const persistOptions = (
      useWorkbenchStore as unknown as {
        persist: { getOptions: () => { name?: string; version?: number } };
      }
    ).persist.getOptions();
    expect(persistOptions.name).toBe(STORAGE_KEY);
    expect(persistOptions.version).toBe(1);
  });

  it('partialize 持久化 root + activeLeafId + leafStates，排除 draggingTab/dropZone', async () => {
    const { useWorkbenchStore } = await import('../workbenchStore');

    const newRoot: SplitNode = {
      type: 'leaf',
      id: 'leaf-persist',
      tabs: [
        { id: 'tab-p1', moduleId: 'assets', title: '资产管理', icon: 'Package', dirty: false },
      ],
      activeTabId: 'tab-p1',
    };

    useWorkbenchStore.setState({
      root: newRoot,
      activeLeafId: 'leaf-persist',
      leafStates: {
        'leaf-persist': {
          tabs: { 'tab-p1': { id: 'tab-p1', moduleId: 'assets' } },
          activeTabId: 'tab-p1',
        },
      },
      // transient 字段应被 partialize 排除
      draggingTab: { id: 'tab-p1', leafId: 'leaf-persist', moduleId: 'assets' },
      dropZone: { zone: 'left', targetLeafId: 'leaf-persist', denied: false },
    });

    await flushPersist();

    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    expect(parsed.state.root).toBeDefined();
    expect(parsed.state.root.id).toBe('leaf-persist');
    expect(parsed.state.activeLeafId).toBe('leaf-persist');
    expect(parsed.state.leafStates).toBeDefined();
    expect(parsed.state.leafStates['leaf-persist'].activeTabId).toBe('tab-p1');
    // transient 字段必须不写入
    expect(parsed.state.draggingTab).toBeUndefined();
    expect(parsed.state.dropZone).toBeUndefined();
  });

  it('从 localStorage rehydrate 后 root + activeLeafId 恢复', async () => {
    // 预置 localStorage（模拟"用户上次打开了资产管理 tab"）
    const persistedState = {
      state: {
        root: {
          type: 'leaf',
          id: 'restored-leaf',
          tabs: [
            { id: 'restored-tab', moduleId: 'assets', title: '资产管理', icon: 'Package', dirty: false },
          ],
          activeTabId: 'restored-tab',
        },
        activeLeafId: 'restored-leaf',
        leafStates: {
          'restored-leaf': {
            tabs: { 'restored-tab': { id: 'restored-tab', moduleId: 'assets' } },
            activeTabId: 'restored-tab',
          },
        },
      },
      version: 1,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persistedState));

    // 强制模块重新评估 → create() 重跑 → persist 重 hydrate
    vi.resetModules();
    const { useWorkbenchStore: freshStore } = await import('../workbenchStore');
    await flushPersist();

    const root = freshStore.getState().root;
    expect(root.type).toBe('leaf');
    if (root.type === 'leaf') {
      expect(root.id).toBe('restored-leaf');
      expect(root.tabs.length).toBe(1);
      expect(root.tabs[0].moduleId).toBe('assets');
    }
    expect(freshStore.getState().activeLeafId).toBe('restored-leaf');
  });

  it('空 localStorage 启动时 root 为初始空 Leaf', async () => {
    localStorage.clear();
    vi.resetModules();
    const { useWorkbenchStore: freshStore } = await import('../workbenchStore');
    await flushPersist();

    const state = freshStore.getState();
    expect(state.root.type).toBe('leaf');
    if (state.root.type === 'leaf') {
      expect(state.root.tabs.length).toBe(0);
      expect(state.root.activeTabId).toBeNull();
    }
    expect(state.activeLeafId).toBeNull();
  });
});
