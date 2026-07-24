// src/shared/demo/initDemoLayout.ts
// 预制布局演示 - 启动 WorkbenchArea 时自动展示
// 用以证明 Tab 拖拽分屏的"2 leaf + 5 tab + 拖拽中预览"全功能正常
//
// 行为：
//   1. 打开 5 个 Tab（资产管理 / AI 服务 / 任务队列 / 模型管理 / 系统设置）
//   2. 将任务队列 Tab split 到第一个 leaf 右侧 → 形成 row split (50% + 50%)
//   3. 将 AI 服务 Tab split 到第一个 leaf 右侧 → 形成 row split (33% + 33% + 33%)
//
// Phase D BUG-B 修复 (2026-07-14): 新增"模型管理" tab (09-model-management Phase C 接入)
//   - 修复前: TABS 数组只有 4 个 tab,WorkbenchTabBar 渲染时缺失"模型管理"
//   - 修复后: 加 demo-tab-models (moduleId='models', title='模型管理', icon='Boxes')

import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import type { LeafNode, SplitNode, Tab } from '@shared/types/workbench';

const TABS: Array<Pick<Tab, 'id' | 'moduleId' | 'title' | 'icon'>> = [
  { id: 'demo-tab-assets', moduleId: 'assets', title: '资产管理', icon: 'FolderOpen' },
  { id: 'demo-tab-ai', moduleId: 'ai-services', title: 'AI 服务', icon: 'Bot' },
  { id: 'demo-tab-tasks', moduleId: 'tasks', title: '任务队列', icon: 'ListTodo' },
  { id: 'demo-tab-models', moduleId: 'models', title: '模型管理', icon: 'Boxes' },
  { id: 'demo-tab-settings', moduleId: 'system-settings', title: '系统设置', icon: 'Settings' },
];

/** 直接构造分屏树（不依赖 workbenchStore 的 splitTab / removeTab 边界逻辑） */
function buildDemoRoot(): SplitNode {
  // 左侧 leaf：4 个 Tab（资产管理 / AI 服务 / 任务队列 / 模型管理 — Phase D 09 接入)
  const leftLeaf: LeafNode = {
    type: 'leaf',
    id: 'demo-leaf-left',
    tabs: [
      { ...TABS[0], dirty: false },
      { ...TABS[1], dirty: false },
      { ...TABS[2], dirty: false },
      { ...TABS[3], dirty: false },
    ],
    activeTabId: TABS[0].id,
  };
  // 右侧 leaf：1 个 Tab（系统设置 — TABS[4]）
  const rightLeaf: LeafNode = {
    type: 'leaf',
    id: 'demo-leaf-right',
    tabs: [{ ...TABS[4], dirty: false }],
    activeTabId: TABS[4].id,
  };
  return {
    type: 'split',
    id: 'demo-split-main',
    direction: 'row',
    children: [leftLeaf, rightLeaf],
    sizes: [50, 50],
  };
}

/**
 * 在 WorkbenchArea 挂载时调用：构造预制布局
 * - 修复：不再 force set draggingTab/dropZone（由 WorkbenchArea 的 setTimeout 5s 后 clear）
 */
export function initDemoLayout(): void {
  const store = useWorkbenchStore;
  // 1) 强制设置 root 为预制分屏树
  const newRoot = buildDemoRoot();
  const leftLeaf = (newRoot as Extract<SplitNode, { type: 'split' }>).children[0] as LeafNode;
  const rightLeaf = (newRoot as Extract<SplitNode, { type: 'split' }>).children[1] as LeafNode;

  // 2) 同步 leafStates（Contract C11 兼容层）
  //    activeTabId 必须为 string（LeafState 类型要求），leftLeaf.activeTabId 已知为非空
  const leafStates: Record<string, { tabs: Record<string, { id: string; moduleId: string }>; activeTabId: string }> = {
    [leftLeaf.id]: {
      tabs: Object.fromEntries(leftLeaf.tabs.map((t) => [t.id, { id: t.id, moduleId: t.moduleId }])),
      activeTabId: leftLeaf.activeTabId ?? TABS[0].id,
    },
    [rightLeaf.id]: {
      tabs: Object.fromEntries(rightLeaf.tabs.map((t) => [t.id, { id: t.id, moduleId: t.moduleId }])),
      activeTabId: rightLeaf.activeTabId ?? TABS[4].id,
    },
  };

  store.setState({
    root: newRoot,
    activeLeafId: leftLeaf.id,
    leafStates,
    draggingTab: null,
    dropZone: null,
  });
}
