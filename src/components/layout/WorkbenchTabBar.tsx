// src/components/layout/WorkbenchTabBar.tsx
// 工作区 Tab 标签栏
// Design §2 — 订阅 workbenchStore 中所有 Leaf 的 tabs（跨 Leaf 渲染）
// Contract C11: useDragTab 集成 + activeTabId 响应式
// P0 修复 (2026-07-07): TabBar 外层 div + 每个 Tab 元素都做 drop 目标
//   - 修复前：WorkbenchTabBar 与 TabPane 是 DOM 兄弟节点，dragover/drop 不冒泡
//   - 修复后：Plan A (外层 div 兜底) + Plan B (Tab 元素精准 9 宫格)
// Bug 2 修复 (2026-07-08): 桌面端 Tauri WebView 禁用 HTML5 native drag
//   - 改用 useTauriDrag (PointerEvent 模拟)
//   - Web 端继续走 HTML5 drag（向后兼容，调用点不变）
//   - Tab 元素挂 onMouseDown 替代 onDragStart
// Phase D BUG-B 修复 (2026-07-14): 顶 tab 增加"模型管理"
//   - 修复前: initDemoLayout.ts 的 TABS 数组漏注册 models,WorkbenchTabBar 渲染缺失
//   - 修复后: 真因修复在 src/shared/demo/initDemoLayout.ts (TABS 加 demo-tab-models)
//   - 本文件保持纯渲染器职责: tab 注册表位于 initDemoLayout.ts,此处仅消费 store

import { useState, useCallback, useRef, useMemo } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  useWorkbenchStore,
  setActiveTab as setActiveTabStore,
  type TabWithLeaf,
} from '@shared/stores/workbenchStore';
import { useDragTab } from '@shared/hooks/useDragTab';
import { useTauriDrag, IS_TAURI } from '@shared/hooks/useTauriDrag';
import ContextMenu from './ContextMenu';
import type { ContextMenuItem } from './ContextMenu';
import type { Tab, SplitNode } from '@shared/types/workbench';
import { getIcon } from '@shared/icons';

interface WorkbenchTabBarProps {
  /** 如果传入, 只渲染该 leaf 的 tabs, drop target 用该 leafId. 不传 = 顶部全局 TabBar(现有行为) */
  leafScope?: {
    leafId: string;
    tabs: Tab[];
  };
}

export default function WorkbenchTabBar({ leafScope }: WorkbenchTabBarProps = {}) {
  // P0 修复：渲染所有 Leaf 的 tabs（不只 active leaf），让跨 Leaf 拖拽目标可见
  // 用 useMemo + root 引用保持稳定（避免 useShallow 在新对象上无限重渲染）
  const root = useWorkbenchStore((s) => s.root);
  const tabs = useMemo<TabWithLeaf[]>(() => {
    // leafScope 模式: 只渲染指定 leaf 的 tabs
    if (leafScope) {
      return leafScope.tabs.map((t) => ({ ...t, leafId: leafScope.leafId }));
    }
    // 全局模式: 递归所有 leaf (现有行为)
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
    walk(root);
    return result;
  }, [leafScope, root]);
  const activeLeafId = useWorkbenchStore((s) => s.activeLeafId);
  const setActiveTabMethod = useWorkbenchStore((s) => s.setActiveTab);
  const closeTab = useWorkbenchStore((s) => s.closeTab);
  const closeOtherTabs = useWorkbenchStore((s) => s.closeOtherTabs);
  const closeTabsToRight = useWorkbenchStore((s) => s.closeTabsToRight);

  // Plan A + B 都需要 useDragTab 的 onDragOver/onDrop/onDragLeave
  const {
    onDragStart: hookOnDragStart,
    onDragOver: hookOnDragOver,
    onDrop: hookOnDrop,
    onDragLeave: hookOnDragLeave,
    onDragEnd: hookOnDragEnd,
  } = useDragTab();

  // Bug 2 修复：Tauri 桌面端用 PointerEvent 模拟拖拽（避免 WebView 禁用 HTML5 drag）
  // 桌面端也支持 mousedown → 拖拽
  const { onMouseDown: tauriOnMouseDown } = useTauriDrag();

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    tabId: string;
  } | null>(null);

  const [scrollOffset, setScrollOffset] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  // 响应式订阅活跃 Tab ID（按 activeLeafId 查找）
  // leafScope 模式: 查找该 leaf 的 activeTabId
  // 全局模式: 查找 activeLeafId 的 activeTabId
  const effectiveActiveTabId = useWorkbenchStore((s) => {
    const targetLeafId = leafScope?.leafId ?? activeLeafId;
    if (!targetLeafId) return null;
    const ls = s.leafStates?.[targetLeafId];
    if (ls) return ls.activeTabId;
    // 递归查找 root 树
    function findLeafActiveId(node: typeof s.root): string | null {
      if (node.type === 'leaf' && node.id === targetLeafId) return node.activeTabId;
      if (node.type === 'split') {
        for (const child of node.children) {
          const id = findLeafActiveId(child);
          if (id !== null) return id;
        }
      }
      return null;
    }
    return findLeafActiveId(s.root);
  });

  const handleTabClick = useCallback(
    (tab: Tab & { leafId: string }) => {
      // leafScope 模式: 固定用 leafScope.leafId
      const targetLeafId = leafScope?.leafId ?? tab.leafId;
      // 优先使用 standalone setActiveTab（兼容 leafStates 合约层）
      setActiveTabStore(targetLeafId, tab.id);
      // 同时调用 store 方法以保持 root 树同步
      setActiveTabMethod(targetLeafId, tab.id);
    },
    [setActiveTabMethod, leafScope]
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

  // 拖拽开始 — 委托给 useDragTab Hook
  // 修复: 直接传 tab.leafId 作为 sourceLeafId
  // 删掉 setActiveLeafId + finally 恢复(反模式,触发额外 store 变化,加剧 React 重渲染延迟)
  const handleDragStart = useCallback(
    (e: React.DragEvent, tab: Tab & { leafId: string }) => {
      hookOnDragStart(tab, e, tab.leafId);
    },
    [hookOnDragStart]
  );

  const handleDragEnd = useCallback(() => {
    hookOnDragEnd();
  }, [hookOnDragEnd]);

  // 右键菜单项（按 tabId 找位置 — 跨 Leaf 时按全 tabs 中的 index）
  const getContextMenuItems = useCallback(
    (tabId: string): ContextMenuItem[] => {
      const tabIndex = tabs.findIndex((t) => t.id === tabId);
      return [
        { id: 'close', label: '关闭', onClick: () => closeTab(tabId) },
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

  // TabBar 容器的 ref（用于在事件触发时读取 rect 作为 feasibility）
  const tabBarContainerRef = useRef<HTMLDivElement>(null);

  if (tabs.length === 0) return null;

  // 在事件触发时读 ref（不在 render 时读，避免初次渲染 ref 为 null 的问题）
  const getTabBarRect = (): DOMRect | undefined => {
    const el = tabBarContainerRef.current;
    if (!el || typeof el.getBoundingClientRect !== 'function') return undefined;
    return el.getBoundingClientRect();
  };

  return (
    <div
      ref={tabBarContainerRef}
      className="flex items-center h-9 border-b border-border bg-card shrink-0 overflow-hidden"
      // ── Plan A: TabBar 整体做 drop 兜底（任意空白处可触发 split 到 activeLeafId/leafScope.leafId）──
      onDragOver={(e) => {
        const targetLeafId = leafScope?.leafId ?? activeLeafId;
        if (targetLeafId) {
          hookOnDragOver(e, targetLeafId, getTabBarRect());
        }
      }}
      onDragLeave={(e) => {
        // 仅当离开整个 TabBar 容器（不是 Tab 之间的边界）时清状态
        hookOnDragLeave(e);
      }}
      onDrop={(e) => {
        const targetLeafId = leafScope?.leafId ?? activeLeafId;
        if (targetLeafId) {
          hookOnDrop(e, targetLeafId, getTabBarRect());
        }
      }}
    >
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
          const isActive =
            tab.id === effectiveActiveTabId &&
            tab.leafId === (leafScope?.leafId ?? activeLeafId);
          const Icon = getIcon(tab.icon);

          return (
            <div
              key={`${tab.leafId}-${tab.id}`}
              // Bug 2 修复：桌面端禁用 HTML5 native drag（WebView 显示禁止符号）
              // 改用 onMouseDown → useTauriDrag (PointerEvent)
              draggable={!IS_TAURI}
              onDragStart={(e) => handleDragStart(e, tab)}
              onDragEnd={handleDragEnd}
              onMouseDown={(e) => {
                // 桌面端：mousedown 启动拖拽（仅在 Tauri 环境下）
                if (IS_TAURI) {
                  // 防御性 fallback: tab.leafId 由 useMemo 注入，但若 memo 异常未重算
                  // （如极快点击触发 stale closure），用 activeLeafId/leafScope.leafId 兜底
                  // 保证 setDraggingTab 写入的 leafId 始终有效
                  const effectiveLeafId =
                    tab.leafId ?? leafScope?.leafId ?? activeLeafId ?? '';
                  tauriOnMouseDown(e, tab, effectiveLeafId);
                }
              }}
              onContextMenu={(e) => handleContextMenu(e, tab.id)}
              onClick={() => handleTabClick(tab)}
              // ── Plan B: Tab 元素自身做 drop 目标（精准 9 宫格）──
              // feasibilityRect = tabBar 容器的 rect（实际分屏在 Leaf 级别，需要大尺寸验证）
              onDragOver={(e) => {
                // 阻止冒泡到 TabBar 容器的 Plan A handler，避免 dropZone 被覆盖
                e.stopPropagation();
                // 跳过源 Tab 自身（避免 self-drop）
                const dt = useWorkbenchStore.getState().draggingTab;
                if (dt && dt.id === tab.id && dt.leafId === tab.leafId) return;
                // leafScope 模式: drop 到该 leaf (固定), 全局模式: drop 到原 tab.leafId
                const targetLeafId = leafScope?.leafId ?? tab.leafId;
                hookOnDragOver(e, targetLeafId, getTabBarRect());
              }}
              onDragLeave={(e) => {
                e.stopPropagation();
                hookOnDragLeave(e);
              }}
              onDrop={(e) => {
                e.stopPropagation();
                const targetLeafId = leafScope?.leafId ?? tab.leafId;
                hookOnDrop(e, targetLeafId, getTabBarRect());
              }}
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
