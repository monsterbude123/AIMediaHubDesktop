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

  // ── F7 修复: migrate 清理 system-settings tab (commit 59df40b) ──

  it('migrate A1: persisted root 中含 system-settings tab → rehydrate 后该 tab 被移除，其他 tab 保留', async () => {
    // 预置 localStorage: 单 leaf 含 system-settings + assets 两个 tab
    // 注意: zustand persist 仅在 version 不匹配时调用 migrate，因此这里使用 version: 0 触发迁移
    const persistedState = {
      state: {
        root: {
          type: 'leaf',
          id: 'leaf-f7',
          tabs: [
            { id: 'tab-sys', moduleId: 'system-settings', title: '系统设置', icon: 'Settings', dirty: false },
            { id: 'tab-asset', moduleId: 'assets', title: '资产管理', icon: 'Package', dirty: false },
          ],
          activeTabId: 'tab-asset',
        },
        activeLeafId: 'leaf-f7',
      },
      version: 0,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persistedState));

    vi.resetModules();
    const { useWorkbenchStore: freshStore } = await import('../workbenchStore');
    await flushPersist();

    const root = freshStore.getState().root;
    expect(root.type).toBe('leaf');
    if (root.type === 'leaf') {
      expect(root.id).toBe('leaf-f7');
      expect(root.tabs.length).toBe(1);
      expect(root.tabs[0].moduleId).toBe('assets');
      expect(root.tabs[0].id).toBe('tab-asset');
      // activeTabId 原本指向 tab-asset，移除 system-settings 后不变
      expect(root.activeTabId).toBe('tab-asset');
    }
  });

  it('migrate A2: activeTabId 指向被移除的 system-settings tab → 重置为剩余 tabs[0].id', async () => {
    const persistedState = {
      state: {
        root: {
          type: 'leaf',
          id: 'leaf-f7-active',
          tabs: [
            { id: 'tab-sys-active', moduleId: 'system-settings', title: '系统设置', icon: 'Settings', dirty: false },
            { id: 'tab-asset2', moduleId: 'assets', title: '资产管理', icon: 'Package', dirty: false },
          ],
          // activeTabId 故意指向要被移除的 tab
          activeTabId: 'tab-sys-active',
        },
        activeLeafId: 'leaf-f7-active',
      },
      version: 0,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persistedState));

    vi.resetModules();
    const { useWorkbenchStore: freshStore } = await import('../workbenchStore');
    await flushPersist();

    const root = freshStore.getState().root;
    expect(root.type).toBe('leaf');
    if (root.type === 'leaf') {
      expect(root.tabs.length).toBe(1);
      // activeTabId 被重置为剩余 tabs[0].id（不指向被移除的 tab-sys-active）
      expect(root.activeTabId).not.toBe('tab-sys-active');
      expect(root.activeTabId).toBe('tab-asset2');
    }
  });

  it('migrate A3: 嵌套 split 中含 system-settings tab → 递归清理', async () => {
    // 预置 split 树：根 split (row) 下有两个子节点
    // left leaf 含 assets tab
    // right 嵌套 split 含 inner-leaf-1 (system-settings) + inner-leaf-2 (ai-services)
    const persistedState = {
      state: {
        root: {
          type: 'split',
          id: 'root-split',
          direction: 'row',
          sizes: [50, 50],
          children: [
            {
              type: 'leaf',
              id: 'left-leaf',
              tabs: [
                { id: 'left-tab1', moduleId: 'assets', title: '资产管理', icon: 'Package', dirty: false },
              ],
              activeTabId: 'left-tab1',
            },
            {
              type: 'split',
              id: 'inner-split',
              direction: 'column',
              sizes: [40, 60],
              children: [
                {
                  type: 'leaf',
                  id: 'inner-leaf-1',
                  tabs: [
                    { id: 'inner-tab-sys', moduleId: 'system-settings', title: '系统设置', icon: 'Settings', dirty: false },
                  ],
                  activeTabId: 'inner-tab-sys',
                },
                {
                  type: 'leaf',
                  id: 'inner-leaf-2',
                  tabs: [
                    { id: 'inner-tab-ai', moduleId: 'ai-services', title: 'AI服务', icon: 'Bot', dirty: false },
                  ],
                  activeTabId: 'inner-tab-ai',
                },
              ],
            },
          ],
        },
        activeLeafId: 'left-leaf',
      },
      version: 0,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persistedState));

    vi.resetModules();
    const { useWorkbenchStore: freshStore } = await import('../workbenchStore');
    await flushPersist();

    const root = freshStore.getState().root;
    expect(root.type).toBe('split');
    if (root.type === 'split') {
      expect(root.id).toBe('root-split');
      expect(root.children.length).toBe(2);
      // left leaf: 保留 assets tab
      const leftLeaf = root.children[0];
      if (leftLeaf.type === 'leaf') {
        expect(leftLeaf.tabs.length).toBe(1);
        expect(leftLeaf.tabs[0].moduleId).toBe('assets');
      }
      // right 嵌套 split: inner-leaf-1 的 system-settings 应被清理 → 空 leaf
      const innerSplit = root.children[1];
      if (innerSplit.type === 'split') {
        const innerLeaf1 = innerSplit.children[0];
        const innerLeaf2 = innerSplit.children[1];
        if (innerLeaf1.type === 'leaf' && innerLeaf2.type === 'leaf') {
          expect(innerLeaf1.tabs.length).toBe(0);
          // 生产代码 stripSystemSettingsTabs 在 filtered.length === 0 时设 activeTabId 为 undefined
          expect(innerLeaf1.activeTabId == null).toBe(true);
          expect(innerLeaf2.tabs.length).toBe(1);
          expect(innerLeaf2.tabs[0].moduleId).toBe('ai-services');
        }
      }
    }
  });

  it('migrate A4: persisted root 中无 system-settings tab → 不变更', async () => {
    const persistedState = {
      state: {
        root: {
          type: 'leaf',
          id: 'leaf-no-sys',
          tabs: [
            { id: 'tab-asset3', moduleId: 'assets', title: '资产管理', icon: 'Package', dirty: false },
            { id: 'tab-ai3', moduleId: 'ai-services', title: 'AI服务', icon: 'Bot', dirty: false },
          ],
          activeTabId: 'tab-asset3',
        },
        activeLeafId: 'leaf-no-sys',
      },
      version: 0,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persistedState));

    vi.resetModules();
    const { useWorkbenchStore: freshStore } = await import('../workbenchStore');
    await flushPersist();

    const root = freshStore.getState().root;
    expect(root.type).toBe('leaf');
    if (root.type === 'leaf') {
      // 全部 tab 保留，activeTabId 不变
      expect(root.tabs.length).toBe(2);
      expect(root.tabs[0].id).toBe('tab-asset3');
      expect(root.tabs[1].id).toBe('tab-ai3');
      expect(root.activeTabId).toBe('tab-asset3');
    }
  });

  it('migrate A5: 空 split / split 下 leaf 全部清空 → 安全处理（不抛错）', async () => {
    // 边界 1: root 是 split，但子 leaf 都是空的
    const persistedState = {
      state: {
        root: {
          type: 'split',
          id: 'empty-split',
          direction: 'row',
          sizes: [50, 50],
          children: [
            { type: 'leaf', id: 'empty-l1', tabs: [], activeTabId: null },
            { type: 'leaf', id: 'empty-l2', tabs: [], activeTabId: null },
          ],
        },
        activeLeafId: null,
      },
      version: 0,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persistedState));

    let threw: unknown = null;
    let rootAfter: unknown = null;
    try {
      vi.resetModules();
      const { useWorkbenchStore: freshStore } = await import('../workbenchStore');
      await flushPersist();
      rootAfter = freshStore.getState().root;
    } catch (e) {
      threw = e;
    }
    expect(threw).toBeNull();
    // 结构保持：root 仍是 split，children 数量不变
    expect(rootAfter).toBeDefined();
    const r = rootAfter as { type: string; children?: unknown[] };
    expect(r.type).toBe('split');
    expect(r.children?.length).toBe(2);

    // 边界 2: root 单 leaf 只含一个 system-settings tab → 移除后空 leaf
    localStorage.clear();
    const singleSysState = {
      state: {
        root: {
          type: 'leaf',
          id: 'only-sys-leaf',
          tabs: [
            { id: 'only-sys-tab', moduleId: 'system-settings', title: '系统设置', icon: 'Settings', dirty: false },
          ],
          activeTabId: 'only-sys-tab',
        },
        activeLeafId: 'only-sys-leaf',
      },
      version: 0,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(singleSysState));

    vi.resetModules();
    const { useWorkbenchStore: freshStore2 } = await import('../workbenchStore');
    await flushPersist();

    const root2 = freshStore2.getState().root;
    expect(root2.type).toBe('leaf');
    if (root2.type === 'leaf') {
      // 唯一 tab 被移除 → 空 leaf，activeTabId 应为 null/undefined
      expect(root2.tabs.length).toBe(0);
      expect(root2.activeTabId == null).toBe(true);
    }
  });
});
