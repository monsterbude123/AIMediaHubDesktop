// src/shared/stores/workbenchStore.ts
// 工作区状态 — 管理 Tab 打开/关闭/移动/分屏
// 与 contracts/domain-models.md §2-3 对齐
// Invariants: I1-I5 (domain-models.md §3.6)

import { create } from 'zustand';
import type { SplitNode, Tab, DropZone, LeafNode, SplitBranch } from '@shared/types/workbench';
import { useModuleRegistryStore } from './moduleRegistryStore';

// ── ID 生成 ──

let counter = 0;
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

export interface WorkbenchState {
  /** 分屏树根节点 */
  root: SplitNode;
  /** 当前活跃 Leaf ID */
  activeLeafId: string | null;
  /** 正在拖拽的 Tab 信息 */
  draggingTab: { tabId: string; leafId: string; moduleId: string } | null;
  /** 当前拖拽落点信息 */
  dropZone: { zone: DropZone; targetLeafId: string; denied: boolean } | null;

  // === Actions ===
  openModule: (moduleId: string, data?: unknown) => void;
  closeTab: (tabId: string) => void;
  closeOtherTabs: (tabId: string) => void;
  closeTabsToRight: (tabId: string) => void;
  moveTab: (tabId: string, targetLeafId: string, index?: number) => void;
  splitTab: (tabId: string, targetLeafId: string, zone: DropZone) => void;
  setActiveTab: (leafId: string, tabId: string) => void;
  setActiveLeafId: (leafId: string | null) => void;
  setDraggingTab: (info: WorkbenchState['draggingTab']) => void;
  setDropZone: (info: WorkbenchState['dropZone']) => void;
  /** 设置分屏 sizes */
  setSplitSizes: (splitId: string, sizes: number[]) => void;
  /** 合并所有 Leaf 为单个（移动端切换用） */
  collapseToSingleLeaf: () => void;
}

export const useWorkbenchStore = create<WorkbenchState>((set, get) => ({
  root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
  activeLeafId: null,
  draggingTab: null,
  dropZone: null,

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

    const result = removeTab(state.root, tabId);
    if (!result) return;

    const newActiveLeafId = getActiveLeafId(result.newRoot);
    set({
      root: result.newRoot,
      activeLeafId: newActiveLeafId,
      draggingTab: state.draggingTab?.tabId === tabId ? null : state.draggingTab,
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

    // 从源移除 Tab
    const removeResult = removeTab(state.root, tabId);
    if (!removeResult) return;

    let newRoot = removeResult.newRoot;

    // 创建新 Leaf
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

    // 将目标 Leaf 和新 Leaf 包裹为 Split
    newRoot = replaceLeafWithSplit(newRoot, targetLeafId, direction, newLeaf, insertBefore);

    // 清理源 Leaf（如果变为空）
    const sourceAfter = findLeaf(newRoot, sourceLeaf.id);
    if (sourceAfter && sourceAfter.tabs.length === 0) {
      const collapseResult = collapseEmptyLeaf(newRoot, sourceLeaf.id, tab);
      newRoot = collapseResult.newRoot;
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
}));

// ── Selectors ──

/** 空 Tab 数组常量，保持 selector 引用稳定（避免 Zustand v5 无限重渲染） */
const EMPTY_TABS: Tab[] = [];

/** 获取活跃 Leaf 的 tabs */
export function selectTabsOfActiveLeaf(state: WorkbenchState): Tab[] {
  if (!state.activeLeafId) return EMPTY_TABS;
  const leaf = findLeaf(state.root, state.activeLeafId);
  return leaf?.tabs ?? EMPTY_TABS;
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
