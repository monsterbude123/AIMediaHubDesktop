// src/components/layout/WorkbenchArea.tsx
// Phase 3: 工作区主区域 — 接受显式 Props 或从 store 读取（向后兼容）

import { Package } from 'lucide-react';
import type { SplitNode, DropZone, Tab } from '@shared/types/workbench';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import SplitRoot from './SplitRoot';
import { DropOverlay } from './DropOverlay';
import { useDragTab } from '@shared/hooks/useDragTab';

interface TabWithLeaf {
  id: string;
  moduleId: string;
  title: string;
  icon?: string;
  leafId: string;
}

interface WorkbenchAreaProps {
  /** 分屏树根节点（可选，不传则从 store 读取） */
  splitRoot?: SplitNode | null;
  /** 所有 Leaf 的所有 tabs（可选） */
  allTabs?: TabWithLeaf[];
  /** 当前活跃 Leaf ID（可选） */
  activeLeafId?: string | null;
  /** 模块组件注册表（可选） */
  moduleComponents?: Record<string, React.ComponentType<any>>;
  /** 禁用分屏（Tablet 断点） */
  splitDisabled?: boolean;
  /** 回调（可选，不传则直接操作 store） */
  onSetActiveTab?: (leafId: string, tabId: string) => void;
  onCloseTab?: (tabId: string) => void;
  onSplitTab?: (tabId: string, targetLeafId: string, zone: DropZone) => void;
  onMoveTab?: (tabId: string, targetLeafId: string, index?: number) => void;
  onSetSplitSizes?: (splitId: string, sizes: number[]) => void;
}

export default function WorkbenchArea(props: WorkbenchAreaProps = {}) {
  // 从 store 读取（向后兼容：当无显式 Props 时）
  const rootFromStore = useWorkbenchStore((s) => s.root);
  const modules = useModuleRegistryStore((s) => s.modules);
  const setActiveTab = useWorkbenchStore((s) => s.setActiveTab);
  const closeTab = useWorkbenchStore((s) => s.closeTab);
  const openModule = useWorkbenchStore((s) => s.openModule);
  const setSplitSizes = useWorkbenchStore((s) => s.setSplitSizes);

  const { dropOverlayState, dragGhostState, onSplit, onCancel } = useDragTab();
  const splitDisabled = props.splitDisabled ?? false;

  const splitRoot = props.splitRoot ?? rootFromStore;
  const moduleComponents = props.moduleComponents ??
    Object.fromEntries(Array.from(modules.entries()).map(([id, def]) => [id, def.component]));
  const onSetActiveTab = props.onSetActiveTab ?? ((leafId, tabId) => setActiveTab(leafId, tabId));
  const onCloseTab = props.onCloseTab ?? ((tabId) => closeTab(tabId));
  const onSetSplitSizes = props.onSetSplitSizes ?? ((splitId, sizes) => setSplitSizes(splitId, sizes));
  const onNewTab = () => openModule('assets');

  // 判断是否有任何 Tab
  const hasTabs = (() => {
    if (!splitRoot) return false;
    if (splitRoot.type === 'leaf') return splitRoot.tabs.length > 0;
    function checkTabs(node: SplitNode): boolean {
      if (node.type === 'leaf') return node.tabs.length > 0;
      return node.children.some(checkTabs);
    }
    return checkTabs(splitRoot);
  })();

  // 统计 Leaf 数量
  const leafCount = (() => {
    if (!splitRoot) return 0;
    if (splitRoot.type === 'leaf') return splitRoot.tabs.length > 0 ? 1 : 0;
    function countLeaves(node: SplitNode): number {
      if (node.type === 'leaf') return node.tabs.length > 0 ? 1 : 0;
      return node.children.reduce((sum, c) => sum + countLeaves(c), 0);
    }
    return countLeaves(splitRoot);
  })();

  // 构造 draggingTab 对象
  const draggingTab: Tab | null = (() => {
    const dt = dragGhostState.tab;
    if (!dt) return null;
    const moduleDef = modules.get(dt.moduleId);
    return {
      id: dt.id,
      moduleId: dt.moduleId,
      title: moduleDef?.name ?? dt.moduleId,
      icon: moduleDef?.icon ?? 'File',
    };
  })();

  // 空态
  if (!hasTabs) {
    return (
      <div className="flex-1 min-h-0 overflow-auto bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Package className="w-16 h-16 text-muted-foreground/30" />
          <span className="text-sm">选择一个文件开始浏览</span>
          <span className="text-xs text-muted-foreground/50">使用 Ctrl+P 快速打开文件</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 overflow-hidden bg-background" data-scroll-region="primary">
      {splitRoot && (
        <SplitRoot
          node={splitRoot}
          moduleComponents={moduleComponents}
          isSplitMode={splitDisabled ? false : splitRoot.type === 'split'}
          allLeafCount={splitDisabled ? 1 : leafCount}
          onSetActiveTab={onSetActiveTab}
          onCloseTab={onCloseTab}
          onNewTab={onNewTab}
          onSplitTab={splitDisabled ? undefined : (props.onSplitTab ?? ((_tabId, _targetLeafId, _zone) => {
            // ponytail: splitTab 由 useDragTab hook 处理
          }))}
          onMoveTab={splitDisabled ? undefined : (props.onMoveTab ?? (() => {}))}
          onSetSplitSizes={onSetSplitSizes}
        />
      )}

      {/* DropOverlay — Tablet 禁用分屏 */}
      {!splitDisabled && (
      <DropOverlay
        visible={dropOverlayState.visible}
        targetLeafId={dropOverlayState.targetLeafId}
        dropZone={dropOverlayState.dropZone}
        targetRect={dropOverlayState.targetRect}
        draggingTab={draggingTab}
        onSplit={onSplit}
        onCancel={onCancel}
      />
      )}
    </div>
  );
}
