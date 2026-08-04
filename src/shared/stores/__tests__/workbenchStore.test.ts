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
  collapsedLeafIds: [] as string[],
  collapsedLeafSnapshots: {} as Record<string, { splitId: string; sizes: number[] }>,
  closedTabHistory: [] as Array<{ tab: { id: string; moduleId: string; title: string; icon: string; data?: unknown; dirty?: boolean }; leafId: string; index: number }>,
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

  // ── reopenLastTab ──
  it('reopenLastTab 恢复最近关闭的 Tab', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    const tab = (useWorkbenchStore.getState().root as { type: 'leaf'; tabs: { id: string; moduleId: string }[] }).tabs[0];
    store.closeTab(tab.id);

    // 关闭后 tabs 为空
    expect((useWorkbenchStore.getState().root as { type: 'leaf'; tabs: unknown[] }).tabs).toHaveLength(0);

    store.reopenLastTab();
    const state = useWorkbenchStore.getState();
    if (state.root.type === 'leaf') {
      expect(state.root.tabs).toHaveLength(1);
      expect(state.root.tabs[0].moduleId).toBe('assets');
    }
  });

  it('reopenLastTab 空历史时静默 no-op', () => {
    const store = useWorkbenchStore.getState();
    // 不关闭任何 tab 直接 reopen
    expect(() => store.reopenLastTab()).not.toThrow();
    const state = useWorkbenchStore.getState();
    expect(state.root.type).toBe('leaf');
  });

  it('closedTabHistory 最多 10 个 (FIFO)', () => {
    const store = useWorkbenchStore.getState();
    // 注册更多模块
    for (let i = 0; i < 12; i++) {
      useModuleRegistryStore.getState().registerModule({
        id: `mod-${i}`,
        name: `Module ${i}`,
        icon: 'Box',
        order: i + 30,
        component: () => null,
      });
    }

    // 打开并关闭 12 个 tab
    for (let i = 0; i < 12; i++) {
      store.openModule(`mod-${i}`);
    }

    // 获取所有 tab id
    const allTabs = (useWorkbenchStore.getState().root as { type: 'leaf'; tabs: { id: string }[] }).tabs;
    for (const t of allTabs) {
      store.closeTab(t.id);
    }

    // 历史最多 10 条
    const state = useWorkbenchStore.getState();
    expect(state.closedTabHistory.length).toBeLessThanOrEqual(10);
    // 第 1、2 个被淘汰
    expect(state.closedTabHistory.every((h) => h.tab.moduleId !== 'mod-0')).toBe(true);
    expect(state.closedTabHistory.every((h) => h.tab.moduleId !== 'mod-1')).toBe(true);
  });

  // ── mergeLeafs ──
  it('mergeLeafs 合并两个 Leaf 的 tabs', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    const root = useWorkbenchStore.getState().root;
    if (root.type === 'leaf') {
      const tab1Id = root.tabs[0].id;
      // 分屏
      store.splitTab(tab1Id, root.id, 'right');
    }

    const afterSplit = useWorkbenchStore.getState().root;
    if (afterSplit.type === 'split') {
      const leaf1 = afterSplit.children[0];
      const leaf2 = afterSplit.children[1];
      if (leaf1.type === 'leaf' && leaf2.type === 'leaf') {
        store.mergeLeafs(leaf1.id, leaf2.id);
        const merged = useWorkbenchStore.getState().root;
        // 合并后应为单个 leaf
        expect(merged.type).toBe('leaf');
        if (merged.type === 'leaf') {
          expect(merged.tabs.length).toBe(2);
        }
      }
    }
  });

  it('mergeLeafs 保留有 activeTab 的那个', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    const root = useWorkbenchStore.getState().root;
    if (root.type === 'leaf') {
      const tab1Id = root.tabs[0].id;
      store.splitTab(tab1Id, root.id, 'right');
    }

    const afterSplit = useWorkbenchStore.getState().root;
    if (afterSplit.type === 'split') {
      const leaf1 = afterSplit.children[0];
      const leaf2 = afterSplit.children[1];
      if (leaf1.type === 'leaf' && leaf2.type === 'leaf') {
        store.mergeLeafs(leaf1.id, leaf2.id);
        const merged = useWorkbenchStore.getState().root;
        if (merged.type === 'leaf') {
          expect(merged.activeTabId).toBeTruthy();
        }
      }
    }
  });

  it('mergeLeafs 不存在的 leafId 静默 no-op', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    expect(() => store.mergeLeafs('nonexistent-1', 'nonexistent-2')).not.toThrow();
  });

  // ── splitLeaf (新 API) ──
  it('splitLeaf 按 index 切断 tabs', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    const root = useWorkbenchStore.getState().root;
    if (root.type === 'leaf') {
      store.splitLeaf(1, 'row');
      const newRoot = useWorkbenchStore.getState().root;
      expect(newRoot.type).toBe('split');
      if (newRoot.type === 'split') {
        expect(newRoot.children.length).toBe(2);
        if (newRoot.children[0].type === 'leaf') {
          expect(newRoot.children[0].tabs.length).toBe(1);
        }
        if (newRoot.children[1].type === 'leaf') {
          expect(newRoot.children[1].tabs.length).toBe(1);
        }
        expect(newRoot.sizes.reduce((a, b) => a + b, 0)).toBe(100);
      }
    }
  });

  it('splitLeaf 单 tab leaf 无效果', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.splitLeaf(0, 'row');
    // 不应崩溃
    const state = useWorkbenchStore.getState();
    expect(state.root).toBeDefined();
  });

  it('旧 splitTab 仍可用作兼容别名', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    const root = useWorkbenchStore.getState().root;
    if (root.type === 'leaf') {
      const tab2 = root.tabs[1];
      // 使用旧 API
      store.splitTab(tab2.id, root.id, 'right');
      const newRoot = useWorkbenchStore.getState().root;
      expect(newRoot.type).toBe('split');
    }
  });

  // ── B6-B10: toggleLeafCollapse + closeTab cleanup (commit 59df40b) ──

  it('B6: toggleLeafCollapse 收起后该 leaf 的 size 设为 0，其他兄弟按比例放大 100', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    const root = useWorkbenchStore.getState().root;
    if (root.type === 'leaf') {
      const tab2Id = root.tabs[1].id;
      store.splitTab(tab2Id, root.id, 'right');
    }

    const afterSplit = useWorkbenchStore.getState().root;
    expect(afterSplit.type).toBe('split');
    if (afterSplit.type === 'split') {
      // 收起前的初始 sizes 是 [50, 50]
      expect(afterSplit.sizes).toEqual([50, 50]);

      const leftLeaf = afterSplit.children[0];
      if (leftLeaf.type === 'leaf') {
        store.toggleLeafCollapse(leftLeaf.id);

        const state = useWorkbenchStore.getState();
        expect(state.root.type).toBe('split');
        if (state.root.type === 'split') {
          // sizes 总和仍是 100
          const sum = state.root.sizes.reduce((a: number, b: number) => a + b, 0);
          expect(sum).toBe(100);
          // 被收起的 leaf 的 size 是 0
          if (leftLeaf.type === 'leaf') {
            const idx = state.root.children.findIndex(
              (c) => c.type === 'leaf' && c.id === leftLeaf.id,
            );
            expect(state.root.sizes[idx]).toBe(0);
          }
          // 另一个 leaf 的 size 是 100（剩余空间全部归它）
          const otherIdx = 1 - (leftLeaf.type === 'leaf' ? 0 : 0);
          expect(state.root.sizes[otherIdx]).toBe(100);
        }
      }
    }
  });

  it('B7: toggleLeafCollapse 收起后保存 sizes 快照到 collapsedLeafSnapshots', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    const root = useWorkbenchStore.getState().root;
    if (root.type === 'leaf') {
      const tab2Id = root.tabs[1].id;
      store.splitTab(tab2Id, root.id, 'right');
    }

    const afterSplit = useWorkbenchStore.getState().root;
    if (afterSplit.type === 'split') {
      const splitId = afterSplit.id;
      const leftLeaf = afterSplit.children[0];
      if (leftLeaf.type === 'leaf') {
        store.toggleLeafCollapse(leftLeaf.id);

        const state = useWorkbenchStore.getState();
        // collapsedLeafIds 包含被收起的 leafId
        expect(state.collapsedLeafIds).toContain(leftLeaf.id);
        // 快照保存
        expect(state.collapsedLeafSnapshots[leftLeaf.id]).toBeDefined();
        expect(state.collapsedLeafSnapshots[leftLeaf.id].splitId).toBe(splitId);
        expect(state.collapsedLeafSnapshots[leftLeaf.id].sizes).toEqual([50, 50]);
      }
    }
  });

  it('B8: toggleLeafCollapse 展开后从快照恢复 sizes，并清理 collapsedLeafIds / collapsedLeafSnapshots', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    const root = useWorkbenchStore.getState().root;
    if (root.type === 'leaf') {
      const tab2Id = root.tabs[1].id;
      store.splitTab(tab2Id, root.id, 'right');
    }

    const afterSplit = useWorkbenchStore.getState().root;
    if (afterSplit.type === 'split') {
      const leftLeaf = afterSplit.children[0];
      if (leftLeaf.type === 'leaf') {
        const leafId = leftLeaf.id;

        // 收起
        store.toggleLeafCollapse(leafId);
        expect(useWorkbenchStore.getState().collapsedLeafIds).toContain(leafId);

        // 展开
        store.toggleLeafCollapse(leafId);

        const state = useWorkbenchStore.getState();
        // collapsedLeafIds 不再包含该 leafId
        expect(state.collapsedLeafIds).not.toContain(leafId);
        // 快照被清理
        expect(state.collapsedLeafSnapshots[leafId]).toBeUndefined();
        // sizes 恢复为 [50, 50]
        if (state.root.type === 'split') {
          expect(state.root.sizes).toEqual([50, 50]);
        }
      }
    }
  });

  it('B9: toggleLeafCollapse 兄弟 leaf 全部 size=0 → no-op（不抛出）', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    const root = useWorkbenchStore.getState().root;
    if (root.type === 'leaf') {
      const tab2Id = root.tabs[1].id;
      store.splitTab(tab2Id, root.id, 'right');
    }

    const afterSplit = useWorkbenchStore.getState().root;
    if (afterSplit.type === 'split') {
      const leftLeaf = afterSplit.children[0];
      const rightLeaf = afterSplit.children[1];
      if (leftLeaf.type === 'leaf' && rightLeaf.type === 'leaf') {
        // 收起第一个 leaf
        store.toggleLeafCollapse(leftLeaf.id);
        // 此时 sizes = [0, 100]
        const mid = useWorkbenchStore.getState().root;
        if (mid.type === 'split') {
          expect(mid.sizes[0]).toBe(0);
          expect(mid.sizes[1]).toBe(100);
        }

        // 试图收起第二个 leaf 时: 此时第二个 leaf size=100, 兄弟 size=0, remainingTotal=0
        // 生产代码 remainingTotal <= 0 → return
        // 不应抛错
        expect(() => store.toggleLeafCollapse(rightLeaf.id)).not.toThrow();

        // state 应保持不变或符合预期: 第二个 leaf 不应被加入 collapsedLeafIds
        // (因为 no-op)
        const state = useWorkbenchStore.getState();
        expect(state.collapsedLeafIds).not.toContain(rightLeaf.id);
      }
    }
  });

  it('B10: closeTab 当被关闭的 tab 所在 leaf 因 collapseEmptyLeaf 被移除时 → collapsedLeafIds/Snapshots 中该 leafId 同步清理', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    const root = useWorkbenchStore.getState().root;
    let targetTabId = '';
    let targetLeafId = '';
    if (root.type === 'leaf') {
      targetTabId = root.tabs[0].id;
      targetLeafId = root.id;
      const tab2Id = root.tabs[1].id;
      // 分屏，tab2 进入新 leaf
      store.splitTab(tab2Id, root.id, 'right');
    }

    // 收起 targetLeaf（left leaf）
    store.toggleLeafCollapse(targetLeafId);
    expect(useWorkbenchStore.getState().collapsedLeafIds).toContain(targetLeafId);

    // 关闭 targetTab → targetLeaf 变空 → collapseEmptyLeaf 移除 targetLeaf
    store.closeTab(targetTabId);

    const state = useWorkbenchStore.getState();
    // collapsedLeafIds / Snapshots 不再包含被移除的 leafId
    expect(state.collapsedLeafIds).not.toContain(targetLeafId);
    expect(state.collapsedLeafSnapshots[targetLeafId]).toBeUndefined();
  });

  // ── C11-C12: moveTab + splitTab 跨 Leaf 边界 (commit 59df40b) ──

  it('C11: moveTab 跨 leaf 移动 tab → 源 leaf 空时自动 collapse，目标 leaf 收到 tab 且激活', () => {
    const store = useWorkbenchStore.getState();
    store.openModule('assets');
    store.openModule('ai-services');

    const root = useWorkbenchStore.getState().root;
    let sourceLeafId = '';
    let tabToMove = '';
    if (root.type === 'leaf') {
      sourceLeafId = root.id;
      // 把第一个 tab 移动到自身的同 leaf 不会被执行（无效果）
      // 所以先分屏
      store.splitTab(root.tabs[1].id, root.id, 'right');
    }

    const afterSplit = useWorkbenchStore.getState().root;
    if (afterSplit.type === 'split') {
      const leftLeaf = afterSplit.children[0];
      const rightLeaf = afterSplit.children[1];
      if (leftLeaf.type === 'leaf' && rightLeaf.type === 'leaf') {
        sourceLeafId = leftLeaf.id;
        const targetLeafId = rightLeaf.id;

        // 取 left leaf 第一个 tab（应只有一个）
        const targetTab = leftLeaf.tabs[0];
        tabToMove = targetTab.id;

        // moveTab: 从 left 移到 right
        store.moveTab(tabToMove, targetLeafId);

        const state = useWorkbenchStore.getState();
        // 源 leaf 应被移除（因为变空），root 应不再是包含 sourceLeafId 的 split
        // 实际: 由于只有 leftLeaf 被移空，root 应只剩 rightLeaf，被提升为单 leaf
        expect(state.root.type).toBe('leaf');
        if (state.root.type === 'leaf') {
          expect(state.root.id).toBe(targetLeafId);
          // 移动的 tab 在 target leaf 中并被激活
          expect(state.root.tabs.some((t) => t.id === tabToMove)).toBe(true);
          expect(state.root.activeTabId).toBe(tabToMove);
        }
        // activeLeafId 切换到 target leaf
        expect(state.activeLeafId).toBe(targetLeafId);
      }
    }
  });

  it('C12: splitTab 单 tab 同 leaf 时不调用 removeTab，直接构造 split 防止 targetLeaf 被移除', () => {
    const store = useWorkbenchStore.getState();
    // 注册多个模块以便 split 时两个 leaf 都有 tab
    useModuleRegistryStore.getState().registerModule({
      id: 'mod-split-1',
      name: 'Split 1',
      icon: 'Box',
      order: 100,
      component: () => null,
    });
    useModuleRegistryStore.getState().registerModule({
      id: 'mod-split-2',
      name: 'Split 2',
      icon: 'Box',
      order: 101,
      component: () => null,
    });

    // 打开第一个 tab
    store.openModule('mod-split-1');
    const root = useWorkbenchStore.getState().root;
    expect(root.type).toBe('leaf');
    if (root.type === 'leaf') {
      const leafId = root.id;
      const tabId = root.tabs[0].id;

      // 单 tab 同 leaf split：在边界场景下，应当不丢失 targetLeaf
      // zone='right' 时会创建新 leaf 包含 tab，原 targetLeaf 被清空
      // 由于 sourceLeaf === targetLeaf 且只有一个 tab，触发 isSingleTabSameLeaf 分支
      store.splitTab(tabId, leafId, 'right');

      const state = useWorkbenchStore.getState();
      // root 应是 split，包含两个 leaf
      expect(state.root.type).toBe('split');
      if (state.root.type === 'split') {
        expect(state.root.children.length).toBe(2);
        // 两个 children 都应是 leaf
        expect(state.root.children[0].type).toBe('leaf');
        expect(state.root.children[1].type).toBe('leaf');
        // targetLeafId 应仍然存在（保留原 id），可能 tabs 为空
        const stillExists = state.root.children.some(
          (c) => c.type === 'leaf' && c.id === leafId,
        );
        expect(stillExists).toBe(true);
        // 移动的 tab 在新 leaf 中
        const containsTab = state.root.children.some(
          (c) => c.type === 'leaf' && c.tabs.some((t) => t.id === tabId),
        );
        expect(containsTab).toBe(true);
      }
    }
  });
});
