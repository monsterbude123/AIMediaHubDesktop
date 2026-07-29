// src/shared/stores/workbenchStore.ts
// 工作区状态 — 管理 Tab 打开/关闭/移动/分屏
// 与 contracts/domain-models.md §2-3 对齐
// Invariants: I1-I5 (domain-models.md §3.6)

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { SplitNode, Tab, DropZone, LeafNode, SplitBranch } from '@shared/types/workbench';
import { useModuleRegistryStore } from './moduleRegistryStore';

// ── ID 生成 ──

let counter = 0;
/**
 * F7 修复辅助函数:递归遍历 workbench SplitNode,移除所有 moduleId === 'system-settings' 的 tab。
 * 历史 binary 曾错误地把 system-settings 作为 tab 打开,导致 TabBar 出现"系统设置"。
 * 现在 system-settings 是覆盖式模块,启动时清理残留 tab 防止视觉污染。
 */
function stripSystemSettingsTabs(node: unknown): unknown {
  if (!node || typeof node !== 'object') return node;
  const n = node as Record<string, unknown>;
  if (n.type === 'leaf' && Array.isArray(n.tabs)) {
    const filtered = (n.tabs as Array<{ moduleId?: string }>).filter(
      (t) => t.moduleId !== 'system-settings',
    );
    // 如果 activeTabId 指向被移除的 tab,需要重置
    let activeTabId = n.activeTabId as string | undefined;
    if (activeTabId && !filtered.some((t: unknown) => (t as { id?: string }).id === activeTabId)) {
      activeTabId = filtered.length > 0 ? (filtered[0] as { id?: string }).id : undefined;
    }
    return { ...n, tabs: filtered, activeTabId };
  }
  if (n.type === 'split' && Array.isArray(n.children)) {
    return {
      ...n,
      children: (n.children as unknown[]).map(stripSystemSettingsTabs),
    };
  }
  return node;
}

function uid(prefix: string): string {
  return `${prefix}-${++counter}-${Math.random().toString(36).slice(2, 8)}`;
}

// ── 树操作辅助函数 ──

/** 递归查找 Leaf 节点 */
function findLeaf(node: SplitNode, leafId: string): LeafNode | null {
  if (node.type === 'leaf') {
    return node.id === leafId ? node : null;
  }
  for (const child of node.children) {
    const found = findLeaf(child, leafId);
    if (found) return found;
  }
  return null;
}

/** 递归查找包含指定 Tab 的 Leaf */
function findLeafByTab(node: SplitNode, tabId: string): LeafNode | null {
  if (node.type === 'leaf') {
    return node.tabs.some((t) => t.id === tabId) ? node : null;
  }
  for (const child of node.children) {
    const found = findLeafByTab(child, tabId);
    if (found) return found;
  }
  return null;
}

/** 递归收集所有 Tab */
function collectAllTabs(node: SplitNode): Tab[] {
  if (node.type === 'leaf') return [...node.tabs];
  return node.children.flatMap(collectAllTabs);
}

/** 查找指定 Tab 是否存在（返回 tab 对象或 null） */
function findTab(node: SplitNode, predicate: (t: Tab) => boolean): { tab: Tab; leaf: LeafNode } | null {
  if (node.type === 'leaf') {
    const tab = node.tabs.find(predicate);
    return tab ? { tab, leaf: node } : null;
  }
  for (const child of node.children) {
    const result = findTab(child, predicate);
    if (result) return result;
  }
  return null;
}

/** 获取活跃 Leaf（返回 root 树中第一个有 Tab 的 Leaf） */
function getActiveLeafId(root: SplitNode): string | null {
  if (root.type === 'leaf') {
    return root.tabs.length > 0 ? root.id : null;
  }
  for (const child of root.children) {
    const id = getActiveLeafId(child);
    if (id) return id;
  }
  return null;
}

/** 确保 root 中有一个有效的 Leaf（若 root 为空 Leaf 则返回它，否则返回第一个 Leaf） */
function ensureLeaf(root: SplitNode): LeafNode {
  if (root.type === 'leaf') return root;
  // 返回第一个子节点中的 Leaf
  const first = root.children[0];
  if (first.type === 'leaf') return first;
  return ensureLeaf(first);
}

/** 深度克隆 SplitNode（不可变更新基础） */
function cloneNode(node: SplitNode): SplitNode {
  if (node.type === 'leaf') {
    return { ...node, tabs: [...node.tabs] };
  }
  return {
    ...node,
    children: node.children.map(cloneNode),
    sizes: [...node.sizes],
  };
}

/** 在树中替换指定 ID 的节点，返回新树 */
function replaceNode(root: SplitNode, targetId: string, replacement: SplitNode): SplitNode {
  if (root.id === targetId) return replacement;
  if (root.type === 'split') {
    return {
      ...root,
      children: root.children.map((c) => replaceNode(c, targetId, replacement)),
    };
  }
  return root;
}

/** 从树中移除指定 Tab，返回 { newRoot, removedTab, sourceLeafId } */
function removeTab(
  root: SplitNode,
  tabId: string
): { newRoot: SplitNode; removedTab: Tab; sourceLeafId: string } | null {
  const leaf = findLeafByTab(root, tabId);
  if (!leaf) return null;

  const tab = leaf.tabs.find((t) => t.id === tabId);
  if (!tab) return null;

  const newRoot = cloneNode(root);
  const newLeaf = findLeaf(newRoot, leaf.id)!;
  newLeaf.tabs = newLeaf.tabs.filter((t) => t.id !== tabId);

  // 如果活跃 Tab 被移除，激活相邻 Tab
  if (newLeaf.activeTabId === tabId) {
    newLeaf.activeTabId = newLeaf.tabs.length > 0 ? newLeaf.tabs[0].id : null;
  }

  // 清理空 Leaf
  return collapseEmptyLeaf(newRoot, leaf.id, tab);
}

/** 如果 Leaf 为空，从父 Split 移除；如果 Split 只剩一个 child，提升 */
function collapseEmptyLeaf(
  root: SplitNode,
  leafId: string,
  removedTab: Tab
): { newRoot: SplitNode; removedTab: Tab; sourceLeafId: string } {
  // 如果 root 就是那个 Leaf
  if (root.type === 'leaf' && root.id === leafId && root.tabs.length === 0) {
    return {
      newRoot: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
      removedTab,
      sourceLeafId: leafId,
    };
  }

  // 查找 leaf 的父 Split
  const result = findParentSplit(root, leafId);
  if (!result) {
    return { newRoot: root, removedTab, sourceLeafId: leafId };
  }

  const { parentSplit, childIndex } = result;
  const newRoot = cloneNode(root);

  // 找到对应的父 Split
  const newParent = findNodeById(newRoot, parentSplit.id) as SplitBranch;
  if (!newParent || newParent.type !== 'split') {
    return { newRoot, removedTab, sourceLeafId: leafId };
  }

  const child = newParent.children[childIndex];
  if (child.type === 'leaf' && child.tabs.length === 0) {
    // 移除空 Leaf
    newParent.children = newParent.children.filter((_, i) => i !== childIndex);
    newParent.sizes = recalculateSizes(newParent.children.length, newParent.sizes);

    // 如果只剩一个 child → 提升
    if (newParent.children.length === 1) {
      return {
        newRoot: replaceNode(newRoot, parentSplit.id, newParent.children[0]),
        removedTab,
        sourceLeafId: leafId,
      };
    }
  }

  return { newRoot, removedTab, sourceLeafId: leafId };
}

/** 查找节点的父 Split 和索引 */
function findParentSplit(
  node: SplitNode,
  childId: string,
): { parentSplit: SplitBranch; childIndex: number } | null {
  if (node.type === 'leaf') return null;
  for (let i = 0; i < node.children.length; i++) {
    if (node.children[i].id === childId) {
      return { parentSplit: node, childIndex: i };
    }
    const found = findParentSplit(node.children[i], childId);
    if (found) return found;
  }
  return null;
}

/** 按 ID 查找节点 */
function findNodeById(node: SplitNode, id: string): SplitNode | null {
  if (node.id === id) return node;
  if (node.type === 'split') {
    for (const child of node.children) {
      const found = findNodeById(child, id);
      if (found) return found;
    }
  }
  return null;
}

/** 重新计算 sizes（均分） */
function recalculateSizes(count: number, _oldSizes: number[]): number[] {
  if (count === 0) return [];
  const equal = 100 / count;
  // 处理浮点精度：最后一个用减法保证总和 100
  const result = Array(count).fill(Math.floor(equal));
  result[count - 1] = 100 - result.slice(0, -1).reduce((a, b) => a + b, 0);
  return result;
}

/** 将 Leaf 替换为 Split，把 targetLeaf 和 newLeaf 包裹在一起 */
function replaceLeafWithSplit(
  root: SplitNode,
  targetLeafId: string,
  direction: 'row' | 'column',
  newLeaf: LeafNode,
  insertBefore: boolean,
): SplitNode {
  const targetLeaf = findLeaf(root, targetLeafId);
  if (!targetLeaf) return root;

  const splitId = uid('split');
  const children = insertBefore ? [newLeaf, targetLeaf] : [targetLeaf, newLeaf];
  const split: SplitBranch = {
    type: 'split',
    id: splitId,
    direction,
    children,
    sizes: [50, 50],
  };

  return replaceNode(root, targetLeafId, split);
}

// ── Store 接口 ──

export interface LeafState {
  /** Tab 列表（按 id 索引） */
  tabs: Record<string, { id: string; moduleId: string }>;
  /** 当前 Leaf 中的活跃 Tab ID */
  activeTabId: string;
}

export interface WorkbenchState {
  /** 分屏树根节点 */
  root: SplitNode;
  /** 当前活跃 Leaf ID */
  activeLeafId: string | null;
  /** 正在拖拽的 Tab 信息（Contract C11: id 而非 tabId） */
  draggingTab: { id: string; leafId: string; moduleId: string } | null;
  /**
   * 当前拖拽落点信息
   * C14 增量修复 (2026-07-07): targetRect 全局化到 store
   *   - 解决 useDragTab 多实例 targetRect 不同步问题（WorkbenchArea 不调用 onDragOver 导致 targetRect 永远 null）
   *   - 所有 useDragTab 实例共享同一个 targetRect，SplitPreview 能正确渲染
   */
  dropZone: {
    zone: DropZone;
    targetLeafId: string;
    denied: boolean;
    /** 目标 Leaf 的 bounding rect（用于 SplitPreview 几何计算 — 全局共享） */
    targetRect?: DOMRect | null;
  } | null;
  /**
   * 扁平 Leaf 状态映射（Contract C11 兼容层）
   * 允许外部通过 setState({ leafStates: ... }) 直接维护，selectActiveTabId/setActiveTab 优先读取
   * 与 root 树互补：root 树是真实持久化结构，leafStates 是合约/响应式订阅层
   */
  leafStates?: Record<string, LeafState>;

  /**
   * 已收起的 Leaf ID 列表（2026-07-20 新增）
   * 收起后 leaf 的 size 设为 0，其他兄弟 leaf 按比例分配空间
   * 展开时恢复收起前的 sizes 快照
   */
  collapsedLeafIds: string[];
  /** 收起前的 sizes 快照：key=leafId, value={ splitId, sizes } */
  collapsedLeafSnapshots: Record<string, { splitId: string; sizes: number[] }>;

  /**
   * 栈式关闭历史（最多 10 个，FIFO）
   * 不 persist — 会话临时
   */
  closedTabHistory: Array<{ tab: Tab; leafId: string; index: number }>;

  // === Actions ===
  openModule: (moduleId: string, data?: unknown) => void;
  closeTab: (tabId: string) => void;
  closeOtherTabs: (tabId: string) => void;
  closeTabsToRight: (tabId: string) => void;
  moveTab: (tabId: string, targetLeafId: string, index?: number) => void;
  /** 旧 splitTab 兼容别名 — 调用 splitLeaf + DnD 逻辑 */
  splitTab: (tabId: string, targetLeafId: string, zone: DropZone) => void;
  setActiveTab: (leafId: string, tabId: string) => void;
  setActiveLeafId: (leafId: string | null) => void;
  setDraggingTab: (info: WorkbenchState['draggingTab']) => void;
  setDropZone: (info: WorkbenchState['dropZone']) => void;
  /** 设置分屏 sizes */
  setSplitSizes: (splitId: string, sizes: number[]) => void;
  /** 合并所有 Leaf 为单个（移动端切换用） */
  collapseToSingleLeaf: () => void;
  /** 切换 leaf 收起/展开状态（2026-07-20 新增） */
  toggleLeafCollapse: (leafId: string) => void;
  /** 栈式撤销关闭 — 恢复最近关闭的 Tab */
  reopenLastTab: () => void;
  /** 合并两个 Leaf 为一个 */
  mergeLeafs: (leafId1: string, leafId2: string) => void;
  /** 基于当前 activeLeaf，从 index 处切断 tabs 分屏 */
  splitLeaf: (index: number, direction: 'row' | 'column') => void;
}

export const useWorkbenchStore = create<WorkbenchState>()(
  persist(
    (set, get) => ({
  root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
  activeLeafId: null,
  draggingTab: null,
  dropZone: null,
  collapsedLeafIds: [],
  collapsedLeafSnapshots: {},
  closedTabHistory: [],

  // ── openModule ──
  openModule: (moduleId, data) => {
    const state = get();
    const moduleDef = useModuleRegistryStore.getState().modules.get(moduleId);
    if (!moduleDef) {
      console.warn(`[workbenchStore] Module "${moduleId}" not registered`);
      return;
    }

    // 查找是否已有此模块的 Tab
    const existing = findTab(state.root, (t) => t.moduleId === moduleId);
    if (existing) {
      set({
        activeLeafId: existing.leaf.id,
      });
      // 激活该 Leaf 中的对应 Tab
      const leaf = findLeaf(state.root, existing.leaf.id);
      if (leaf) {
        const newRoot = cloneNode(state.root);
        const newLeaf = findLeaf(newRoot, existing.leaf.id);
        if (newLeaf) {
          newLeaf.activeTabId = existing.tab.id;
          set({ root: newRoot, activeLeafId: existing.leaf.id });
        }
      }
      return;
    }

    // 创建新 Tab
    const tab: Tab = {
      id: uid(`tab-${moduleId}`),
      moduleId,
      title: moduleDef.name,
      icon: moduleDef.icon,
      data,
      dirty: false,
    };

    // 添加到活跃 Leaf（或第一个 Leaf）
    const newRoot = cloneNode(state.root);
    const targetLeaf = state.activeLeafId
      ? findLeaf(newRoot, state.activeLeafId)
      : null;

    if (targetLeaf) {
      targetLeaf.tabs.push(tab);
      targetLeaf.activeTabId = tab.id;
      set({ root: newRoot, activeLeafId: targetLeaf.id });
    } else {
      // root 是空 Leaf 或初始状态
      if (newRoot.type === 'leaf') {
        newRoot.tabs.push(tab);
        newRoot.activeTabId = tab.id;
        set({ root: newRoot, activeLeafId: newRoot.id });
      } else {
        // 找第一个 Leaf
        const firstLeaf = ensureLeaf(newRoot);
        const actualLeaf = findLeaf(newRoot, firstLeaf.id);
        if (actualLeaf) {
          actualLeaf.tabs.push(tab);
          actualLeaf.activeTabId = tab.id;
          set({ root: newRoot, activeLeafId: actualLeaf.id });
        }
      }
    }

    // Dispatch module:open event
    try {
      window.dispatchEvent(
        new CustomEvent('module:open', {
          detail: {
            event: 'module:open',
            moduleId,
            tabId: tab.id,
            data,
            timestamp: new Date().toISOString(),
          },
        })
      );
    } catch {
      // 事件 dispatch 失败不影响 Store 操作
    }
  },

  // ── closeTab ──
  closeTab: (tabId) => {
    const state = get();
    const leaf = findLeafByTab(state.root, tabId);
    if (!leaf) return;

    const tab = leaf.tabs.find((t) => t.id === tabId);
    if (!tab) return;

    const tabIndex = leaf.tabs.findIndex((t) => t.id === tabId);

    const result = removeTab(state.root, tabId);
    if (!result) return;

    // 栈式关闭历史（最多 10 个，FIFO）
    let nextHistory = [...state.closedTabHistory, { tab: { ...tab }, leafId: leaf.id, index: tabIndex }];
    if (nextHistory.length > 10) nextHistory = nextHistory.slice(nextHistory.length - 10);

    const newActiveLeafId = getActiveLeafId(result.newRoot);

    // 2026-07-20: 清理被移除 leaf 的收起状态
    // 若 sourceLeaf 被 collapseEmptyLeaf 移除（变为空后提升/删除），清除其收起状态避免残留
    const sourceLeafStillExists = findLeaf(result.newRoot, result.sourceLeafId) !== null;
    const nextCollapsedLeafIds = sourceLeafStillExists
      ? state.collapsedLeafIds
      : state.collapsedLeafIds.filter((id) => id !== result.sourceLeafId);
    const nextCollapsedSnapshots = sourceLeafStillExists
      ? state.collapsedLeafSnapshots
      : Object.fromEntries(
          Object.entries(state.collapsedLeafSnapshots).filter(
            ([id]) => id !== result.sourceLeafId
          )
        );

    set({
      root: result.newRoot,
      activeLeafId: newActiveLeafId,
      draggingTab: state.draggingTab?.id === tabId ? null : state.draggingTab,
      collapsedLeafIds: nextCollapsedLeafIds,
      collapsedLeafSnapshots: nextCollapsedSnapshots,
      closedTabHistory: nextHistory,
    });

    // 检查是否还有其他同模块 Tab
    const allTabs = collectAllTabs(result.newRoot);
    const hasOtherTabs = allTabs.some((t) => t.moduleId === tab.moduleId);

    // Dispatch module:close event
    try {
      window.dispatchEvent(
        new CustomEvent('module:close', {
          detail: {
            event: 'module:close',
            tabId,
            moduleId: tab.moduleId,
            hasOtherTabs,
            timestamp: new Date().toISOString(),
          },
        })
      );
    } catch {
      // 静默
    }
  },

  // ── closeOtherTabs ──
  closeOtherTabs: (tabId) => {
    const state = get();
    const leaf = findLeafByTab(state.root, tabId);
    if (!leaf) return;

    const newRoot = cloneNode(state.root);
    const newLeaf = findLeaf(newRoot, leaf.id);
    if (!newLeaf) return;

    const keepTab = newLeaf.tabs.find((t) => t.id === tabId);
    newLeaf.tabs = keepTab ? [keepTab] : [];
    newLeaf.activeTabId = tabId;
    set({ root: newRoot });
  },

  // ── closeTabsToRight ──
  closeTabsToRight: (tabId) => {
    const state = get();
    const leaf = findLeafByTab(state.root, tabId);
    if (!leaf) return;

    const idx = leaf.tabs.findIndex((t) => t.id === tabId);
    if (idx < 0) return;

    const newRoot = cloneNode(state.root);
    const newLeaf = findLeaf(newRoot, leaf.id);
    if (!newLeaf) return;

    newLeaf.tabs = newLeaf.tabs.slice(0, idx + 1);
    if (newLeaf.activeTabId && !newLeaf.tabs.find((t) => t.id === newLeaf.activeTabId)) {
      newLeaf.activeTabId = tabId;
    }
    set({ root: newRoot });
  },

  // ── moveTab ──
  moveTab: (tabId, targetLeafId, index) => {
    const state = get();
    const sourceLeaf = findLeafByTab(state.root, tabId);
    if (!sourceLeaf) return;

    const tab = sourceLeaf.tabs.find((t) => t.id === tabId);
    if (!tab) return;

    // 同 Leaf 不需要移动
    if (sourceLeaf.id === targetLeafId) return;

    // 先从源移除
    const removeResult = removeTab(state.root, tabId);
    if (!removeResult) return;

    // 添加到目标 Leaf
    let newRoot = removeResult.newRoot;
    const targetLeaf = findLeaf(newRoot, targetLeafId);
    if (!targetLeaf) return;

    if (index !== undefined && index >= 0 && index <= targetLeaf.tabs.length) {
      targetLeaf.tabs.splice(index, 0, tab);
    } else {
      targetLeaf.tabs.push(tab);
    }
    targetLeaf.activeTabId = tab.id;

    // 清理可能产生的空 Leaf
    const sourceAfter = findLeaf(newRoot, sourceLeaf.id);
    if (sourceAfter && sourceAfter.tabs.length === 0) {
      const collapseResult = collapseEmptyLeaf(newRoot, sourceLeaf.id, tab);
      newRoot = collapseResult.newRoot;
    }

    set({
      root: newRoot,
      activeLeafId: targetLeafId,
    });
  },

  // ── splitTab ──
  splitTab: (tabId, targetLeafId, zone) => {
    const state = get();
    const sourceLeaf = findLeafByTab(state.root, tabId);
    if (!sourceLeaf) return;

    const tab = sourceLeaf.tabs.find((t) => t.id === tabId);
    if (!tab) return;

    // 创建新 Leaf（包含被拖拽的 tab）
    const newLeaf: LeafNode = {
      type: 'leaf',
      id: uid('leaf'),
      tabs: [tab],
      activeTabId: tab.id,
    };

    // 确定分屏方向和插入位置
    const horizontalZones = ['left', 'right'];
    const isHorizontal = horizontalZones.includes(zone);
    const direction = isHorizontal ? 'row' : 'column';
    const insertBefore = zone === 'left' || zone === 'up';

    // P1 修复 (2026-07-07): 处理 sourceLeaf === targetLeaf 且单 Tab 边界
    // 根因：removeTab 会清空 targetLeaf → collapseEmptyLeaf 移除 targetLeaf
    //   → replaceLeafWithSplit 找不到 targetLeafId → 分屏失败（root 回到原状/变空）
    // 方案 B：检测边界，直接构造 split，跳过 removeTab + collapseEmptyLeaf
    //   - targetLeaf 保留原 id 但 tabs 清空（tab 已移到 newLeaf）
    //   - newLeaf 包含 tab
    //   - split 包含 [emptiedTargetLeaf, newLeaf] 或 [newLeaf, emptiedTargetLeaf]
    const isSingleTabSameLeaf =
      sourceLeaf.id === targetLeafId && sourceLeaf.tabs.length === 1;

    let newRoot: SplitNode;

    if (isSingleTabSameLeaf) {
      // 边界：直接构造 split，不调用 removeTab（避免 targetLeaf 被 collapseEmptyLeaf 移除）
      const targetLeaf = findLeaf(state.root, targetLeafId);
      if (!targetLeaf) return;

      const emptiedTargetLeaf: LeafNode = {
        type: 'leaf',
        id: targetLeaf.id, // 保留原 id
        tabs: [], // tab 已移到 newLeaf
        activeTabId: null,
      };

      const children = insertBefore
        ? [newLeaf, emptiedTargetLeaf]
        : [emptiedTargetLeaf, newLeaf];

      const split: SplitBranch = {
        type: 'split',
        id: uid('split'),
        direction,
        children,
        sizes: [50, 50],
      };

      newRoot = replaceNode(state.root, targetLeafId, split);
    } else {
      // 正常流程：先 removeTab，再 replaceLeafWithSplit
      const removeResult = removeTab(state.root, tabId);
      if (!removeResult) return;

      newRoot = removeResult.newRoot;
      newRoot = replaceLeafWithSplit(
        newRoot,
        targetLeafId,
        direction,
        newLeaf,
        insertBefore
      );

      // 清理源 Leaf（如果变为空）
      // 注意：此处 sourceLeaf.id !== targetLeafId，所以 collapseEmptyLeaf 不会影响 targetLeaf
      const sourceAfter = findLeaf(newRoot, sourceLeaf.id);
      if (sourceAfter && sourceAfter.tabs.length === 0) {
        const collapseResult = collapseEmptyLeaf(newRoot, sourceLeaf.id, tab);
        newRoot = collapseResult.newRoot;
      }
    }

    set({
      root: newRoot,
      activeLeafId: newLeaf.id,
      draggingTab: null,
      dropZone: null,
    });

    // Dispatch drag-end event
    try {
      window.dispatchEvent(
        new CustomEvent('workbench:tab:drag-end', {
          detail: {
            event: 'workbench:tab:drag-end',
            tabId,
            sourceLeafId: sourceLeaf.id,
            targetLeafId,
            zone,
            timestamp: new Date().toISOString(),
          },
        })
      );
    } catch {
      // 静默
    }
  },

  // ── setActiveTab ──
  setActiveTab: (leafId, tabId) => {
    const state = get();
    const newRoot = cloneNode(state.root);
    const leaf = findLeaf(newRoot, leafId);
    if (leaf && leaf.tabs.some((t) => t.id === tabId)) {
      leaf.activeTabId = tabId;
      set({ root: newRoot, activeLeafId: leafId });
    }
  },

  setActiveLeafId: (leafId) => set({ activeLeafId: leafId }),

  setDraggingTab: (info) => set({ draggingTab: info }),

  setDropZone: (info) => set({ dropZone: info }),

  setSplitSizes: (splitId, sizes) => {
    const state = get();
    const newRoot = cloneNode(state.root);
    const node = findNodeById(newRoot, splitId);
    if (node && node.type === 'split') {
      node.sizes = sizes;
      set({ root: newRoot });
    }
  },

  collapseToSingleLeaf: () => {
    const state = get();
    const allTabs = collectAllTabs(state.root);
    if (allTabs.length === 0) {
      set({
        root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
        activeLeafId: null,
        draggingTab: null,
        dropZone: null,
      });
      return;
    }
    const leaf: LeafNode = {
      type: 'leaf',
      id: uid('leaf'),
      tabs: allTabs,
      activeTabId: allTabs[0]?.id ?? null,
    };
    set({
      root: leaf,
      activeLeafId: leaf.id,
      draggingTab: null,
      dropZone: null,
    });
  },

  // ── toggleLeafCollapse ──
  // 收起: 保存当前 split 的 sizes 快照, 将该 leaf 的 size 设为 0, 其他兄弟按比例放大
  // 展开: 从快照恢复 sizes
  toggleLeafCollapse: (leafId) => {
    const state = get();
    const isCollapsed = state.collapsedLeafIds.includes(leafId);

    if (isCollapsed) {
      // ── 展开 ──
      const snapshot = state.collapsedLeafSnapshots[leafId];
      if (!snapshot) return;
      const newRoot = cloneNode(state.root);
      const node = findNodeById(newRoot, snapshot.splitId);
      if (node && node.type === 'split') {
        node.sizes = [...snapshot.sizes];
      }
      set({
        root: newRoot,
        collapsedLeafIds: state.collapsedLeafIds.filter((id) => id !== leafId),
        collapsedLeafSnapshots: Object.fromEntries(
          Object.entries(state.collapsedLeafSnapshots).filter(([id]) => id !== leafId)
        ),
      });
      return;
    }

    // ── 收起 ──
    const parentSplit = findParentSplit(state.root, leafId);
    if (!parentSplit) return;
    const { parentSplit: split, childIndex } = parentSplit;

    const newRoot = cloneNode(state.root);
    const newSplit = findNodeById(newRoot, split.id) as SplitBranch;
    if (!newSplit || newSplit.type !== 'split') return;

    // 保存收起前的 sizes 快照
    const snapshot = { splitId: split.id, sizes: [...newSplit.sizes] };

    // 将被收起的 leaf 的 size 设为 0, 其他兄弟按比例放大
    const collapsedSize = newSplit.sizes[childIndex];
    const remainingTotal = newSplit.sizes.reduce((sum, s, i) => (i === childIndex ? sum : sum + s), 0);
    if (remainingTotal <= 0) return; // 兄弟全为 0 无法收起
    for (let i = 0; i < newSplit.sizes.length; i++) {
      if (i === childIndex) {
        newSplit.sizes[i] = 0;
      } else {
        // 按原比例分配剩余空间, 补上被收起的份额
        newSplit.sizes[i] = (newSplit.sizes[i] / remainingTotal) * 100;
      }
    }
    void collapsedSize; // 仅用于阅读清晰, 不参与计算

    set({
      root: newRoot,
      collapsedLeafIds: [...state.collapsedLeafIds, leafId],
      collapsedLeafSnapshots: {
        ...state.collapsedLeafSnapshots,
        [leafId]: snapshot,
      },
    });
  },

  // ── reopenLastTab ──
  reopenLastTab: () => {
    const state = get();
    if (state.closedTabHistory.length === 0) return; // 空历史，静默 no-op

    const history = [...state.closedTabHistory];
    const entry = history.pop()!;
    const { tab, leafId, index } = entry;

    let newRoot = cloneNode(state.root);
    const targetLeaf = findLeaf(newRoot, leafId);

    if (targetLeaf) {
      // 在原来位置恢复 tab
      const insertAt = Math.min(index, targetLeaf.tabs.length);
      targetLeaf.tabs.splice(insertAt, 0, tab);
      targetLeaf.activeTabId = tab.id;
    } else {
      // 原 Leaf 已不存在，添加到活跃 Leaf 或 root Leaf
      if (newRoot.type === 'leaf') {
        newRoot.tabs.push(tab);
        newRoot.activeTabId = tab.id;
      } else {
        const activeLeaf = state.activeLeafId ? findLeaf(newRoot, state.activeLeafId) : null;
        const dest = activeLeaf ?? ensureLeaf(newRoot);
        const actualDest = findLeaf(newRoot, dest.id);
        if (actualDest) {
          actualDest.tabs.push(tab);
          actualDest.activeTabId = tab.id;
        }
      }
    }

    set({
      root: newRoot,
      closedTabHistory: history,
      activeLeafId: targetLeaf ? leafId : (state.activeLeafId ?? getActiveLeafId(newRoot)),
    });
  },

  // ── mergeLeafs ──
  mergeLeafs: (leafId1, leafId2) => {
    const state = get();
    const leaf1 = findLeaf(state.root, leafId1);
    const leaf2 = findLeaf(state.root, leafId2);
    if (!leaf1 || !leaf2) return; // 任一不存在，静默 no-op

    // 合并 tabs
    const mergedTabs = [...leaf1.tabs, ...leaf2.tabs];
    const activeTabId = leaf1.activeTabId ?? leaf2.activeTabId;

    // 保留 leafId2 的叶子（用 leafId1 也可以，但用 leafId2 作为保留节点）
    let newRoot = cloneNode(state.root);
    const keepLeaf = findLeaf(newRoot, leafId2);
    if (!keepLeaf) return;

    keepLeaf.tabs = mergedTabs;
    keepLeaf.activeTabId = activeTabId;

    // 清空 leaf1 的 tabs（触发 collapseEmptyLeaf）
    const removeLeaf = findLeaf(newRoot, leafId1);
    if (removeLeaf && removeLeaf.id !== keepLeaf.id) {
      removeLeaf.tabs = [];
      removeLeaf.activeTabId = null;

      // collapseEmptyLeaf 移除空 Leaf
      const collapseResult = collapseEmptyLeaf(newRoot, leafId1, mergedTabs[0]);
      newRoot = collapseResult.newRoot;

      // 重新均分 sizes（如果还有父 Split）
      const parentSplit = findParentSplit(newRoot, leafId2);
      if (parentSplit && parentSplit.parentSplit.type === 'split') {
        const newParent = findNodeById(newRoot, parentSplit.parentSplit.id) as SplitBranch;
        if (newParent && newParent.type === 'split') {
          newParent.sizes = recalculateSizes(newParent.children.length, newParent.sizes);
        }
      }
    }

    set({
      root: newRoot,
      activeLeafId: leafId2,
    });
  },

  // ── splitLeaf (新 API) ──
  splitLeaf: (index, direction) => {
    const state = get();
    const activeLeafId = state.activeLeafId;
    if (!activeLeafId) return;

    const leaf = findLeaf(state.root, activeLeafId);
    if (!leaf || leaf.tabs.length <= 1) return; // 单 tab leaf 不需要分屏

    // clamp index
    const splitAt = Math.max(1, Math.min(index, leaf.tabs.length - 1));

    const leftTabs = leaf.tabs.slice(0, splitAt);
    const rightTabs = leaf.tabs.slice(splitAt);

    const leftLeaf: LeafNode = {
      type: 'leaf',
      id: uid('leaf'),
      tabs: leftTabs,
      activeTabId: leftTabs[leftTabs.length - 1]?.id ?? null,
    };

    const rightLeaf: LeafNode = {
      type: 'leaf',
      id: leaf.id, // 复用原 leaf id（作为右侧）
      tabs: rightTabs,
      activeTabId: rightTabs[0]?.id ?? null,
    };

    const split: SplitBranch = {
      type: 'split',
      id: uid('split'),
      direction,
      children: [leftLeaf, rightLeaf],
      sizes: [50, 50],
    };

    const newRoot = replaceNode(state.root, activeLeafId, split);

    set({
      root: newRoot,
      activeLeafId: leftLeaf.id,
      draggingTab: null,
      dropZone: null,
    });
  },
    }),
    {
      name: 'amh-workbench',
      storage: createJSONStorage(() => localStorage),
      // 仅持久化稳定结构（root 树 + activeLeafId + leafStates 兼容层）
      // transient 字段 draggingTab/dropZone 不写（刷新后无意义）
      partialize: (state) => ({
        root: state.root,
        activeLeafId: state.activeLeafId,
        leafStates: state.leafStates,
        collapsedLeafIds: state.collapsedLeafIds,
        collapsedLeafSnapshots: state.collapsedLeafSnapshots,
      }),
      version: 1,
      // F7 修复: 启动时清理残留的 system-settings tab（历史 binary 曾错误地把 system-settings 作为 tab 打开）。
      // system-settings 是覆盖式模块，不应在 TabBar 出现。
      migrate: (persistedState: unknown, _version: number) => {
        const state = persistedState as { root?: unknown } | null;
        if (state && typeof state === 'object' && state.root) {
          state.root = stripSystemSettingsTabs(state.root);
        }
        return state as typeof persistedState;
      },
    },
  ),
);

// ── Selectors ──

/** 空 Tab 数组常量，保持 selector 引用稳定（避免 Zustand v5 无限重渲染） */
const EMPTY_TABS: Tab[] = [];

/** 扩展 Tab（附带 leafId — 用于 WorkbenchTabBar 跨 Leaf 渲染） */
export type TabWithLeaf = Tab & { leafId: string };

/** 获取活跃 Leaf 的 tabs */
export function selectTabsOfActiveLeaf(state: WorkbenchState): Tab[] {
  if (!state.activeLeafId) return EMPTY_TABS;
  const leaf = findLeaf(state.root, state.activeLeafId);
  return leaf?.tabs ?? EMPTY_TABS;
}

/**
 * 获取所有 Leaf 的 tabs（带 leafId 字段）
 *
 * 用途: WorkbenchTabBar 跨 Leaf 渲染所有 Tab，让用户能精准拖到目标 Tab 边缘分屏（VSCode 风格）。
 * 之前只渲染 active leaf 的 tabs，导致跨 Leaf 拖拽时目标 Tab 不可见。
 */
export function selectAllLeafTabs(state: WorkbenchState): TabWithLeaf[] {
  const result: TabWithLeaf[] = [];
  function walk(node: SplitNode) {
    if (node.type === 'leaf') {
      for (const t of node.tabs) {
        result.push({ ...t, leafId: node.id });
      }
      return;
    }
    for (const child of node.children) walk(child);
  }
  walk(state.root);
  return result;
}

/** 获取活跃 Leaf 的活跃 Tab 的 moduleId */
export function selectActiveTabModuleId(state: WorkbenchState): string | null {
  if (!state.activeLeafId) return null;
  const leaf = findLeaf(state.root, state.activeLeafId);
  if (!leaf || !leaf.activeTabId) return null;
  const tab = leaf.tabs.find((t) => t.id === leaf.activeTabId);
  return tab?.moduleId ?? null;
}

/** 获取活跃 Leaf */
export function selectActiveLeaf(state: WorkbenchState): LeafNode | null {
  if (!state.activeLeafId) return null;
  return findLeaf(state.root, state.activeLeafId);
}

/** 获取指定 Leaf */
export function selectLeafById(state: WorkbenchState, leafId: string): LeafNode | null {
  return findLeaf(state.root, leafId);
}

// ── Contract C11: selectActiveTabId / setActiveTab ──

/**
 * 按 leafId 取活跃 Tab ID（Contract C11）
 * 实现为自定义 Hook：内部用 useWorkbenchStore 订阅，保证响应式更新
 * 优先读取 leafStates（Contract / 响应式订阅层），回退到 root 树（生产路径）
 * @returns 活跃 Tab ID；无则返回 null
 */
export function selectActiveTabId(leafId: string): string | null {
  if (!leafId) return null;
  return useWorkbenchStore((state) => {
    // 1. 优先 leafStates（Contract 主路径）
    const ls = state.leafStates?.[leafId];
    if (ls) return ls.activeTabId;
    // 2. 回退 root 树（生产路径）
    const leaf = findLeaf(state.root, leafId);
    return leaf?.activeTabId ?? null;
  });
}

/**
 * 显式 setActiveTab（Contract C11）
 * - 未注册的 leafId / 未注册的 tabId → 静默忽略（不抛错）
 * - 若 leafStates[leafId] 存在则更新 leafStates
 * - 若 root 树中存在该 leaf 则同步更新（保持双源一致）
 */
export function setActiveTab(leafId: string, tabId: string): void {
  if (!leafId || !tabId) return;
  const state = useWorkbenchStore.getState();

  // 1. leafStates 路径（Contract 主路径）
  const ls = state.leafStates?.[leafId];
  if (ls) {
    if (!ls.tabs[tabId]) return; // 未注册的 tabId → 静默忽略
    useWorkbenchStore.setState((prev) => ({
      leafStates: {
        ...(prev.leafStates ?? {}),
        [leafId]: { ...ls, activeTabId: tabId },
      },
    }));
    return;
  }

  // 2. root 树路径（生产回退）
  const leaf = findLeaf(state.root, leafId);
  if (leaf && leaf.tabs.some((t) => t.id === tabId)) {
    useWorkbenchStore.setState((prev) => {
      const newRoot = cloneNode(prev.root);
      const target = findLeaf(newRoot, leafId);
      if (target) {
        target.activeTabId = tabId;
      }
      return { root: newRoot, activeLeafId: leafId };
    });
  }
  // 未注册的 leaf/tab → 静默忽略
}
