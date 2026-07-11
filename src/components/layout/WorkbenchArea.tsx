// src/components/layout/WorkbenchArea.tsx
// 工作区主区域 — 条件渲染 WelcomePanel / SplitRoot + C14 增量挂载 DropOverlay
// Design §2 — 订阅 workbenchStore.root
// Design §C14.1 — 顶层挂载 DropOverlay（Portal-based）

import { useEffect } from 'react';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import WelcomePanel from './WelcomePanel';
import SplitRoot from './SplitRoot';
import { DropOverlay } from './DropOverlay';
import { useDragTab } from '@shared/hooks/useDragTab';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import { initDemoLayout } from '@shared/demo/initDemoLayout';
import type { Tab } from '@shared/types/workbench';

export default function WorkbenchArea() {
  const root = useWorkbenchStore((s) => s.root);
  const modules = useModuleRegistryStore((s) => s.modules);
  const { dropOverlayState, dragGhostState, onSplit, onCancel } = useDragTab();

  // 演示模式：组件挂载时自动初始化预制布局（2 leaf + 4 tab + 拖拽预览）
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const w = window as unknown as { __demoLayoutInit?: boolean };
    if (w.__demoLayoutInit) return;
    w.__demoLayoutInit = true;
    initDemoLayout();
    // 修复: 5 秒后自动 clear draggingTab + dropZone, 避免高亮一直残留
    setTimeout(() => {
      useWorkbenchStore.setState({ draggingTab: null, dropZone: null });
    }, 5000);
  }, []);

  // 判断是否有任何 Tab
  const hasTabs = (() => {
    if (root.type === 'leaf') return root.tabs.length > 0;
    // Split 情况下递归检查
    function checkTabs(node: typeof root): boolean {
      if (node.type === 'leaf') return node.tabs.length > 0;
      return node.children.some(checkTabs);
    }
    return checkTabs(root);
  })();

  // 构造 draggingTab 对象（DropOverlay 需要 Tab 完整字段）
  // 通过 draggingTab.id 从 modules/leaf.tabs 中查找完整 Tab 信息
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

  return (
    <div className="flex flex-col flex-1 overflow-hidden bg-background">
      {hasTabs ? <SplitRoot node={root} /> : <WelcomePanel />}

      {/* C14 增量：全屏透明覆盖层（Portal-based） */}
      <DropOverlay
        visible={dropOverlayState.visible}
        targetLeafId={dropOverlayState.targetLeafId}
        dropZone={dropOverlayState.dropZone}
        targetRect={dropOverlayState.targetRect}
        draggingTab={draggingTab}
        onSplit={onSplit}
        onCancel={onCancel}
      />
    </div>
  );
}
