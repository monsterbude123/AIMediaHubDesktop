// WorkbenchTabBar — 工作区标签栏 (h-9)
// Phase 3: 纯展示组件，接受显式 Props（向后兼容 store 读取）

import { useCallback } from 'react';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { computeDropZone } from '@shared/utils/dropZone';
import Tab from './Tab';
import NewTabButton from './NewTabButton';
import type { Tab as TabType, SplitNode } from '@shared/types/workbench';

/** 递归查找包含指定 Tab 的 Leaf ID */
function findLeafId(root: SplitNode, tabId: string): string | null {
  if (root.type === 'leaf') {
    return root.tabs.some((t) => t.id === tabId) ? root.id : null;
  }
  for (const child of root.children) {
    const result = findLeafId(child, tabId);
    if (result) return result;
  }
  return null;
}

interface TabDef {
  id: string;
  moduleId: string;
  title: string;
  icon?: string;
  isDirty: boolean;
}

interface WorkbenchTabBarProps {
  /** Tab 列表（可选，不传则从 store 读取） */
  tabs?: TabDef[];
  /** 当前活跃 Tab ID（可选） */
  activeTabId?: string | null;
  /** leaf 作用域（可选，向后兼容旧接口） */
  leafScope?: {
    leafId: string;
    tabs: TabType[];
  };
  /** 选择 Tab 回调（可选） */
  onSelectTab?: (tabId: string) => void;
  /** 关闭 Tab 回调（可选） */
  onCloseTab?: (tabId: string) => void;
  /** 新建 Tab 回调（可选） */
  onNewTab?: () => void;
  /** DnD: Tab 拖拽开始回调（可选，不传则从 store fallback） */
  onTabDragStart?: (tabId: string) => void;
  /** DnD: 拖拽经过回调（可选，不传则从 store fallback） */
  onTabDragOver?: (e: React.DragEvent, element: HTMLElement) => void;
  /** DnD: 放置回调（可选，不传则从 store fallback） */
  onTabDrop?: (e: React.DragEvent) => void;
}

export default function WorkbenchTabBar(props: WorkbenchTabBarProps = {}) {
  const root = useWorkbenchStore((s) => s.root);
  const activeLeafId = useWorkbenchStore((s) => s.activeLeafId);
  const leafStates = useWorkbenchStore((s) => s.leafStates);
  const openModule = useWorkbenchStore((s) => s.openModule);
  const closeTab = useWorkbenchStore((s) => s.closeTab);
  const setActiveTab = useWorkbenchStore((s) => s.setActiveTab);

  // 解析 tabs
  let tabs: TabDef[];
  if (props.tabs) {
    tabs = props.tabs;
  } else if (props.leafScope) {
    tabs = props.leafScope.tabs.map((t) => ({
      id: t.id,
      moduleId: t.moduleId,
      title: t.title,
      icon: t.icon,
      isDirty: t.dirty ?? false,
    }));
  } else {
    // 从 store 读取
    const activeLeaf =
      root.type === 'leaf' && root.id === activeLeafId
        ? root
        : root.type === 'split'
          ? (root.children.find(
              (c) => c.type === 'leaf' && c.id === activeLeafId
            ) as Extract<typeof root, { type: 'leaf' }> | undefined)
          : null;
    tabs =
      activeLeaf?.tabs.map((t) => ({
        id: t.id,
        moduleId: t.moduleId,
        title: t.title,
        icon: t.icon,
        isDirty: t.dirty ?? false,
      })) ?? [];
  }

  // 解析 activeTabId
  let activeTabId: string | null;
  if (props.activeTabId !== undefined) {
    activeTabId = props.activeTabId;
  } else if (props.leafScope) {
    activeTabId = leafStates?.[props.leafScope.leafId]?.activeTabId ?? null;
  } else {
    const leaf =
      root.type === 'leaf' && root.id === activeLeafId
        ? root
        : root.type === 'split'
          ? (root.children.find(
              (c) => c.type === 'leaf' && c.id === activeLeafId
            ) as Extract<typeof root, { type: 'leaf' }> | undefined)
          : null;
    activeTabId = leaf?.activeTabId ?? null;
  }

  const handleSelectTab = props.onSelectTab ?? ((tabId) => {
    if (activeLeafId) setActiveTab(activeLeafId, tabId);
  });

  const handleCloseTab = props.onCloseTab ?? ((tabId) => closeTab(tabId));

  const handleNewTab = props.onNewTab ?? (() => openModule('assets'));

  // ── DnD 处理器 ──

  /** 解析拖拽目标 Leaf ID */
  const resolveTargetLeaf = useCallback((target: HTMLElement, root: SplitNode): string => {
    const tabEl = target.closest('[data-tab-id]') as HTMLElement | null;
    if (tabEl) {
      const tabId = tabEl.getAttribute('data-tab-id');
      if (tabId) {
        const leafId = findLeafId(root, tabId);
        if (leafId) return leafId;
      }
    }
    // Fallback: 使用 root 的第一个 Leaf
    if (root.type === 'leaf') return root.id;
    const firstLeaf = root.children.find((c) => c.type === 'leaf');
    return firstLeaf?.id ?? '';
  }, []);

  const handleDragStart = useCallback((_e: React.DragEvent, tabId: string, moduleId: string) => {
    if (props.onTabDragStart) {
      props.onTabDragStart(tabId);
      return;
    }
    const state = useWorkbenchStore.getState();
    const leafId = findLeafId(state.root, tabId);
    if (leafId) {
      state.setDraggingTab({ id: tabId, leafId, moduleId });
    }
  }, [props.onTabDragStart]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (props.onTabDragOver) {
      props.onTabDragOver(e, e.currentTarget as HTMLElement);
      return;
    }
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';

    const state = useWorkbenchStore.getState();
    if (!state.draggingTab) return;

    const target = e.target as HTMLElement;
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const containerEl = e.currentTarget as HTMLElement;
    const feasRect = containerEl.getBoundingClientRect();
    const result = computeDropZone(e.clientX, e.clientY, rect, feasRect);
    const targetLeafId = resolveTargetLeaf(target, state.root);

    useWorkbenchStore.setState({
      dropZone: {
        zone: result.zone,
        targetLeafId,
        denied: result.denied,
        targetRect: rect,
      },
    });
  }, [props.onTabDragOver, resolveTargetLeaf]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    if (props.onTabDrop) {
      props.onTabDrop(e);
      return;
    }
    e.preventDefault();

    const state = useWorkbenchStore.getState();
    const { draggingTab } = state;
    if (!draggingTab) return;

    const target = e.target as HTMLElement;
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const containerEl = e.currentTarget as HTMLElement;
    const feasRect = containerEl.getBoundingClientRect();
    const result = computeDropZone(e.clientX, e.clientY, rect, feasRect);
    const targetLeafId = resolveTargetLeaf(target, state.root);

    if (!targetLeafId || result.denied) {
      state.setDraggingTab(null);
      state.setDropZone(null);
      return;
    }

    if (result.zone === 'center') {
      if (draggingTab.leafId !== targetLeafId) {
        state.moveTab(draggingTab.id, targetLeafId);
      }
    } else {
      state.splitTab(draggingTab.id, targetLeafId, result.zone);
    }

    state.setDraggingTab(null);
    state.setDropZone(null);
  }, [props.onTabDrop, resolveTargetLeaf]);

  // 无 tabs 时不渲染 TabBar
  if (tabs.length === 0) return null;

  return (
    <div
      data-testid="workbench-tabbar"
      className="h-9 shrink-0 flex items-end bg-muted overflow-x-auto"
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {tabs.map((tab) => (
        <Tab
          key={tab.id}
          id={tab.id}
          moduleId={tab.moduleId}
          title={tab.title}
          icon={tab.icon}
          isActive={tab.id === activeTabId}
          isDirty={tab.isDirty}
          onClick={() => handleSelectTab(tab.id)}
          onClose={() => handleCloseTab(tab.id)}
          onDragStart={(e) => handleDragStart(e, tab.id, tab.moduleId)}
        />
      ))}
      <div className="flex-1" />
      <NewTabButton onClick={handleNewTab} />
    </div>
  );
}
