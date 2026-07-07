// src/components/layout/WorkbenchTabBar.tsx
// 工作区 Tab 标签栏
// Design §2 — 订阅 workbenchStore 中活跃 Leaf 的 tabs

import { useState, useCallback, useRef, useMemo } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useShallow } from 'zustand/shallow';
import { useWorkbenchStore, selectTabsOfActiveLeaf } from '@shared/stores/workbenchStore';
import ContextMenu from './ContextMenu';
import type { ContextMenuItem } from './ContextMenu';
import type { Tab } from '@shared/types/workbench';
import { getIcon } from '@shared/icons';

export default function WorkbenchTabBar() {
  const tabs = useWorkbenchStore(useShallow(selectTabsOfActiveLeaf));
  const activeLeafId = useWorkbenchStore((s) => s.activeLeafId);
  const setActiveTab = useWorkbenchStore((s) => s.setActiveTab);
  const closeTab = useWorkbenchStore((s) => s.closeTab);
  const closeOtherTabs = useWorkbenchStore((s) => s.closeOtherTabs);
  const closeTabsToRight = useWorkbenchStore((s) => s.closeTabsToRight);
  const setDraggingTab = useWorkbenchStore((s) => s.setDraggingTab);

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    tabId: string;
  } | null>(null);

  const [scrollOffset, setScrollOffset] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  // 从当前 Leaf 获取活跃 Tab ID（通过 getState 获取最新值，useMemo 依赖 tabs 变化）
  const effectiveActiveTabId = useMemo(() => {
    if (!activeLeafId) return null;
    const state = useWorkbenchStore.getState();
    if (state.root.type === 'leaf' && state.root.id === activeLeafId) {
      return state.root.activeTabId;
    }
    // 递归查找
    function findLeafActiveId(node: typeof state.root): string | null {
      if (node.type === 'leaf' && node.id === activeLeafId) return node.activeTabId;
      if (node.type === 'split') {
        for (const child of node.children) {
          const id = findLeafActiveId(child);
          if (id !== null) return id;
        }
      }
      return null;
    }
    return findLeafActiveId(state.root);
  }, [activeLeafId, tabs]);

  const handleTabClick = useCallback(
    (tab: Tab) => {
      if (activeLeafId) {
        setActiveTab(activeLeafId, tab.id);
      }
    },
    [activeLeafId, setActiveTab]
  );

  const handleTabClose = useCallback(
    (e: React.MouseEvent, tabId: string) => {
      e.stopPropagation();
      closeTab(tabId);
    },
    [closeTab]
  );

  const handleContextMenu = useCallback(
    (e: React.MouseEvent, tabId: string) => {
      e.preventDefault();
      setContextMenu({ x: e.clientX, y: e.clientY, tabId });
    },
    []
  );

  // 拖拽开始
  const handleDragStart = useCallback(
    (e: React.DragEvent, tab: Tab) => {
      if (!activeLeafId) return;
      e.dataTransfer.setData(
        'application/x-workbench-tab',
        JSON.stringify({ tabId: tab.id, sourceLeafId: activeLeafId, moduleId: tab.moduleId })
      );
      e.dataTransfer.effectAllowed = 'move';

      // 创建 ghost 元素
      const ghost = (e.target as HTMLElement).cloneNode(true) as HTMLElement;
      ghost.style.opacity = '0.8';
      ghost.style.position = 'absolute';
      ghost.style.top = '-9999px';
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, 0, 0);
      setTimeout(() => document.body.removeChild(ghost), 0);

      setDraggingTab({ tabId: tab.id, leafId: activeLeafId, moduleId: tab.moduleId });
    },
    [activeLeafId, setDraggingTab]
  );

  const handleDragEnd = useCallback(() => {
    setDraggingTab(null);
  }, [setDraggingTab]);

  // 右键菜单项
  const getContextMenuItems = useCallback(
    (tabId: string): ContextMenuItem[] => {
      const tabIndex = tabs.findIndex((t) => t.id === tabId);
      return [
        {
          id: 'close',
          label: '关闭',
          onClick: () => closeTab(tabId),
        },
        {
          id: 'close-others',
          label: '关闭其他',
          disabled: tabs.length <= 1,
          onClick: () => closeOtherTabs(tabId),
        },
        {
          id: 'close-right',
          label: '关闭右侧',
          disabled: tabIndex >= tabs.length - 1,
          onClick: () => closeTabsToRight(tabId),
        },
      ];
    },
    [tabs, closeTab, closeOtherTabs, closeTabsToRight]
  );

  // 滚动
  const handleScrollLeft = () => setScrollOffset((o) => Math.max(0, o - 120));
  const handleScrollRight = () => setScrollOffset((o) => o + 120);

  if (tabs.length === 0) return null;

  return (
    <div className="flex items-center h-9 border-b border-border bg-card shrink-0 overflow-hidden">
      {/* 左滚动箭头 */}
      {scrollOffset > 0 && (
        <button
          onClick={handleScrollLeft}
          className="shrink-0 px-1 py-0.5 hover:bg-accent"
          aria-label="向左滚动"
        >
          <ChevronLeft className="w-3.5 h-3.5 text-muted-foreground" />
        </button>
      )}

      {/* Tab 列表 */}
      <div
        ref={containerRef}
        className="flex items-center flex-1 overflow-hidden"
        style={{ transform: `translateX(-${scrollOffset}px)`, transition: 'transform 0.15s ease' }}
      >
        {tabs.map((tab) => {
          const isActive = tab.id === effectiveActiveTabId;
          const Icon = getIcon(tab.icon);

          return (
            <div
              key={tab.id}
              draggable
              onDragStart={(e) => handleDragStart(e, tab)}
              onDragEnd={handleDragEnd}
              onContextMenu={(e) => handleContextMenu(e, tab.id)}
              onClick={() => handleTabClick(tab)}
              className={`group flex items-center gap-1.5 px-3 py-1.5 h-full text-xs cursor-pointer shrink-0 border-r border-border transition-colors select-none ${
                isActive
                  ? 'bg-background text-foreground border-t-2 border-t-primary'
                  : 'text-muted-foreground hover:bg-accent border-t-2 border-t-transparent'
              }`}
              role="tab"
              aria-selected={isActive}
            >
              {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
              <span className="truncate max-w-[120px]">{tab.title}</span>
              {tab.dirty && (
                <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
              )}
              <button
                onClick={(e) => handleTabClose(e, tab.id)}
                className={`ml-0.5 p-0.5 rounded-sm hover:bg-accent-foreground/10 transition-opacity shrink-0 ${
                  isActive
                    ? 'opacity-100'
                    : 'opacity-0 group-hover:opacity-100'
                }`}
                aria-label={`关闭 ${tab.title}`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>

      {/* 右滚动箭头 */}
      <button
        onClick={handleScrollRight}
        className="shrink-0 px-1 py-0.5 hover:bg-accent"
        aria-label="向右滚动"
      >
        <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
      </button>

      {/* ContextMenu */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={getContextMenuItems(contextMenu.tabId)}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
}
