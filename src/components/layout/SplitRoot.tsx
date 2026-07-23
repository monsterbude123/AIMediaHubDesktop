// src/components/layout/SplitRoot.tsx
// Phase 3: 递归分屏树渲染器 — 使用 LeafPane / SplitPane
// 桥接层：从 store 读取数据，传递给纯组件（向后兼容旧接口）

import { useCallback } from 'react';
import type { SplitNode, DropZone } from '@shared/types/workbench';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useDragTab } from '@shared/hooks/useDragTab';
import LeafPane from './LeafPane';
import SplitPane from './SplitPane';
import TabPane from './TabPane';

interface SplitRootProps {
  node: SplitNode;
  /** 模块组件注册表（可选） */
  moduleComponents?: Record<string, React.ComponentType<any>>;
  /** 是否在分屏模式（可选） */
  isSplitMode?: boolean;
  /** Leaf 数量（可选） */
  allLeafCount?: number;
  /** 回调（可选） */
  onSetActiveTab?: (leafId: string, tabId: string) => void;
  onCloseTab?: (tabId: string) => void;
  onNewTab?: () => void;
  onSplitTab?: (tabId: string, targetLeafId: string, zone: DropZone) => void;
  onMoveTab?: (tabId: string, targetLeafId: string, index?: number) => void;
  onSetSplitSizes?: (splitId: string, sizes: number[]) => void;
}

export default function SplitRoot(props: SplitRootProps) {
  const { node } = props;

  // 向后兼容：旧接口只传 node
  const useNewInterface = props.moduleComponents !== undefined;

  // 如果使用旧接口（仅 node），直接渲染 TabPane（保持向后兼容）
  if (!useNewInterface) {
    if (node.type === 'leaf') {
      return <TabPane leaf={node} />;
    }

    // 旧接口 SplitBranch
    const collapsedLeafIds = useWorkbenchStore((s) => s.collapsedLeafIds);
    const toggleLeafCollapse = useWorkbenchStore((s) => s.toggleLeafCollapse);
    const setSplitSizes = useWorkbenchStore((s) => s.setSplitSizes);

    const renderOldLeaf = (child: SplitNode) => {
      if (child.type !== 'leaf') return null;
      return <TabPane leaf={child} />;
    };

    const isCollapsedOld = (leafId: string) => collapsedLeafIds.includes(leafId);

    return (
      <SplitPane
        split={node}
        renderLeaf={renderOldLeaf}
        renderSplit={(child) => <SplitRoot node={child} />}
        isCollapsed={isCollapsedOld}
        onToggleCollapse={toggleLeafCollapse}
        onSetSplitSizes={setSplitSizes}
      />
    );
  }

  // ── 新接口：使用 LeafPane ──
  const moduleComponents = props.moduleComponents!;
  const isSplitMode = props.isSplitMode ?? (node.type === 'split');
  const allLeafCount = props.allLeafCount ?? 1;
  const onSetActiveTab = props.onSetActiveTab ?? ((_leafId, _tabId) => {});
  const onCloseTab = props.onCloseTab ?? (() => {});
  const onNewTab = props.onNewTab ?? (() => {});
  const onSetSplitSizes = props.onSetSplitSizes ?? (() => {});

  const collapsedLeafIds = useWorkbenchStore((s) => s.collapsedLeafIds);
  const draggingTab = useWorkbenchStore((s) => s.draggingTab);
  const dropZoneFromStore = useWorkbenchStore((s) => s.dropZone);
  const toggleLeafCollapse = useWorkbenchStore((s) => s.toggleLeafCollapse);
  const { onDragOver: hookOnDragOver, onDragLeave: hookOnDragLeave, onDrop: hookOnDrop } = useDragTab();

  const isCollapsed = useCallback(
    (leafId: string) => collapsedLeafIds.includes(leafId),
    [collapsedLeafIds],
  );

  const renderLeaf = useCallback(
    (child: SplitNode) => {
      if (child.type !== 'leaf') return null;
      const localDropZone: DropZone | null =
        dropZoneFromStore && dropZoneFromStore.targetLeafId === child.id
          ? dropZoneFromStore.zone
          : null;
      const isDenied = dropZoneFromStore?.targetLeafId === child.id && dropZoneFromStore.denied;

      return (
        <LeafPane
          leaf={child}
          showPerLeafTabBar={allLeafCount > 1}
          draggingTab={draggingTab !== null}
          dropZone={localDropZone}
          denied={!!isDenied}
          moduleComponents={moduleComponents}
          onSetActiveTab={onSetActiveTab}
          onCloseTab={onCloseTab}
          onNewTab={onNewTab}
          onDragOver={hookOnDragOver}
          onDragLeave={hookOnDragLeave}
          onDrop={hookOnDrop}
        />
      );
    },
    [allLeafCount, draggingTab, dropZoneFromStore, moduleComponents, onSetActiveTab, onCloseTab, onNewTab, hookOnDragOver, hookOnDragLeave, hookOnDrop],
  );

  const renderSplit = useCallback(
    (child: SplitNode) => (
      <SplitRoot
        node={child}
        moduleComponents={moduleComponents}
        isSplitMode={isSplitMode}
        allLeafCount={allLeafCount}
        onSetActiveTab={onSetActiveTab}
        onCloseTab={onCloseTab}
        onNewTab={onNewTab}
        onSplitTab={props.onSplitTab}
        onMoveTab={props.onMoveTab}
        onSetSplitSizes={onSetSplitSizes}
      />
    ),
    [moduleComponents, isSplitMode, allLeafCount, onSetActiveTab, onCloseTab, onNewTab, props.onSplitTab, props.onMoveTab, onSetSplitSizes],
  );

  if (node.type === 'leaf') {
    return renderLeaf(node);
  }

  return (
    <SplitPane
      split={node}
      renderLeaf={renderLeaf}
      renderSplit={renderSplit}
      isCollapsed={isCollapsed}
      onToggleCollapse={toggleLeafCollapse}
      onSetSplitSizes={onSetSplitSizes}
    />
  );
}

export type { SplitRootProps };
