// src/components/layout/LeafPane.tsx
// Phase 3: Leaf 内容面板 — 纯展示组件，接收显式 Props
// 替代 TabPane 的纯组件版本

import { Suspense } from 'react';
import type { LeafNode, DropZone } from '@shared/types/workbench';
import ModuleViewRenderer from './ModuleViewRenderer';
import DropZoneOverlay from './DropZoneOverlay';
import WorkbenchTabBar from './WorkbenchTabBar';

interface LeafPaneProps {
  leaf: LeafNode;
  /** 是否处于分屏模式（有多个 Leaf 时显示 per-leaf TabBar） */
  showPerLeafTabBar: boolean;
  /** 拖拽状态 */
  draggingTab: boolean;
  dropZone: DropZone | null;
  denied: boolean;
  /** 模块组件注册表 */
  moduleComponents: Record<string, React.ComponentType<any>>;
  /** 回调 */
  onSetActiveTab: (leafId: string, tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
  onDragOver: (e: React.DragEvent, leafId: string) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent, leafId: string) => void;
}

export default function LeafPane({
  leaf,
  showPerLeafTabBar,
  draggingTab,
  dropZone,
  denied,
  moduleComponents,
  onSetActiveTab,
  onCloseTab,
  onNewTab,
  onDragOver,
  onDragLeave,
  onDrop,
}: LeafPaneProps) {
  const activeTab = leaf.tabs.find((t) => t.id === leaf.activeTabId) ?? leaf.tabs[0] ?? null;
  const ModuleComponent = activeTab ? moduleComponents[activeTab.moduleId] : undefined;

  const tabs = leaf.tabs.map((t) => ({
    id: t.id,
    moduleId: t.moduleId,
    title: t.title,
    icon: t.icon,
    isDirty: t.dirty ?? false,
  }));

  return (
    <div
      className="flex flex-col flex-1 min-w-0 overflow-hidden relative"
      data-leaf-id={leaf.id}
      onDragOver={(e) => onDragOver(e, leaf.id)}
      onDragLeave={onDragLeave}
      onDrop={(e) => onDrop(e, leaf.id)}
    >
      {showPerLeafTabBar && (
        <WorkbenchTabBar
          tabs={tabs}
          activeTabId={leaf.activeTabId}
          onSelectTab={(tabId) => onSetActiveTab(leaf.id, tabId)}
          onCloseTab={onCloseTab}
          onNewTab={onNewTab}
        />
      )}

      <div className="flex-1 overflow-auto">
        {activeTab ? (
          <Suspense
            fallback={
              <div className="flex items-center justify-center h-full text-muted-foreground">
                加载中...
              </div>
            }
          >
            {ModuleComponent ? (
              <ModuleComponent tabId={activeTab.id} />
            ) : (
              <ModuleViewRenderer moduleId={activeTab.moduleId} tabId={activeTab.id} />
            )}
          </Suspense>
        ) : (
          <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
            没有打开的标签页
          </div>
        )}
      </div>

      {/* DropZone Overlay */}
      {draggingTab && dropZone && (
        <DropZoneOverlay zone={dropZone} denied={denied} />
      )}
    </div>
  );
}
