// src/components/layout/WorkbenchArea.tsx
// 工作区主区域 — 条件渲染 WelcomePanel / SplitRoot + C14 增量挂载 DropOverlay
// Design §2 — 订阅 workbenchStore.root
// Design §C14.1 — 顶层挂载 DropOverlay（Portal-based）
//
// Workbench tab 持久化 (2026-07-19):
//   - 不再自动调用 initDemoLayout（演示模式），改由 workbenchStore.persist 从 localStorage 恢复
//   - 等待 zustand persist hydration 完成后才决定渲染内容，避免初始空状态闪烁

import { useEffect, useState } from 'react';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import WelcomePanel from './WelcomePanel';
import SplitRoot from './SplitRoot';
import { DropOverlay } from './DropOverlay';
import { useDragTab } from '@shared/hooks/useDragTab';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import type { Tab } from '@shared/types/workbench';

export default function WorkbenchArea() {
  const root = useWorkbenchStore((s) => s.root);
  const modules = useModuleRegistryStore((s) => s.modules);
  const { dropOverlayState, dragGhostState, onSplit, onCancel } = useDragTab();

  // 等待 zustand persist hydration 完成后才渲染内容（避免初始空状态闪烁）
  const [hasHydrated, setHasHydrated] = useState(
    useWorkbenchStore.persist.hasHydrated(),
  );
  useEffect(() => {
    // 已 hydrate（同步情况）→ 不重复订阅
    if (useWorkbenchStore.persist.hasHydrated()) {
      setHasHydrated(true);
      return;
    }
    const unsub = useWorkbenchStore.persist.onFinishHydration(() => {
      setHasHydrated(true);
    });
    return unsub;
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
      {/* hydration 完成后才决定渲染内容；hydration 前留空避免初始空状态闪烁 */}
      {hasHydrated && (hasTabs ? <SplitRoot node={root} /> : <WelcomePanel />)}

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
