// src/components/layout/TabPane.tsx
// TabPane — 单个 Leaf 的内容容器，含本 Leaf 的模块视图 + DnD 落点
// Design §2 — 作为 DnD 落点容器
// Contract C11: useDragTab 集成（替换手写 DnD）
// 回归修复 (2026-07-09): per-leaf WorkbenchTabBar 条件渲染
//   - root.type === 'split' → 渲染 per-leaf bar（VSCode 风格分组, 每个 pane 顶部独立 tab 栏）
//   - root.type === 'leaf'  → 不渲染 per-leaf bar, 顶部 global bar (DesktopShell) 覆盖
//   - 避免: 单 leaf 模式下 顶部 global bar + per-leaf bar 双行重复显示
//   - 关联: spec.md §18.2 INV-LAYOUT-03 (更新) + design.md §C15.3

import { Suspense } from 'react';
import type { LeafNode, DropZone as DropZoneType } from '@shared/types/workbench';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useDragTab } from '@shared/hooks/useDragTab';
import ModuleViewRenderer from './ModuleViewRenderer';
import DropZoneOverlay from './DropZoneOverlay';
import WorkbenchTabBar from './WorkbenchTabBar';

interface TabPaneProps {
  leaf: LeafNode;
}

export default function TabPane({ leaf }: TabPaneProps) {
  const draggingTab = useWorkbenchStore((s) => s.draggingTab);
  const dropZoneFromStore = useWorkbenchStore((s) => s.dropZone);
  // 回归修复 (2026-07-09): 订阅 root.type 用于条件渲染 per-leaf bar
  //   - 仅在 split 模式渲染 per-leaf WorkbenchTabBar, 避免单 leaf 双行重复
  //   - leaf 模式由 DesktopShell 顶部 global bar 覆盖
  const rootType = useWorkbenchStore((s) => s.root.type);

  const {
    onDragOver: hookOnDragOver,
    onDragLeave: hookOnDragLeave,
    onDrop: hookOnDrop,
  } = useDragTab();

  const activeTab = leaf.tabs.find((t) => t.id === leaf.activeTabId) ?? leaf.tabs[0] ?? null;

  // 当前 leaf 是否是 dropZone 的目标；若是则显示 overlay
  const localDropZone: DropZoneType | null =
    dropZoneFromStore && dropZoneFromStore.targetLeafId === leaf.id
      ? dropZoneFromStore.zone
      : null;
  const isDenied = dropZoneFromStore?.targetLeafId === leaf.id && dropZoneFromStore.denied;

  return (
    <div
      className="flex flex-col flex-1 overflow-hidden relative"
      // Bug 2 修复 (2026-07-08): 桌面端 useTauriDrag 通过 data-leaf-id 找 leaf
      data-leaf-id={leaf.id}
      onDragOver={(e) => hookOnDragOver(e, leaf.id)}
      onDragLeave={hookOnDragLeave}
      onDrop={(e) => hookOnDrop(e, leaf.id)}
    >
      {/* 回归修复 (2026-07-09): per-leaf TabBar 条件渲染
          - split 模式: 渲染 per-leaf bar (直接 import 非 lazy, 避免破坏 DnD 事件链路)
          - leaf 模式: 不渲染 (顶部 global bar 已覆盖, 避免双行重复)
          - leafScope 模式: 只渲染该 leaf 的 tabs, drop target 用该 leafId */}
      {rootType === 'split' && (
        <WorkbenchTabBar leafScope={{ leafId: leaf.id, tabs: leaf.tabs }} />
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
            <ModuleViewRenderer moduleId={activeTab.moduleId} tabId={activeTab.id} />
          </Suspense>
        ) : (
          <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
            没有打开的标签页
          </div>
        )}
      </div>

      {/* DropZone Overlay */}
      {draggingTab && localDropZone && (
        <DropZoneOverlay zone={localDropZone} denied={!!isDenied} />
      )}
    </div>
  );
}
