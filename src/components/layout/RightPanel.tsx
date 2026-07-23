// RightPanel — 右侧详情面板 (w-96)
// 完全对齐原型: workbench.html L338-403, assets.html L536-603

import { Suspense } from 'react';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { useWorkbenchStore, selectActiveTabModuleId } from '@shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import { Maximize2, X } from 'lucide-react';

export default function RightPanel() {
  const rightPanelVisible = useLayoutStore((s) => s.rightPanelVisible);
  const rightPanelWidth = useLayoutStore((s) => s.rightPanelWidth);
  const toggleRightPanel = useLayoutStore((s) => s.toggleRightPanel);

  const activeModuleId = useWorkbenchStore(selectActiveTabModuleId);
  const activeModule = useModuleRegistryStore((s) =>
    activeModuleId ? s.modules.get(activeModuleId) : undefined
  );
  const RightPanelComponent = activeModule?.rightPanelComponent;

  if (!rightPanelVisible) return null;

  return (
    <aside
      className="w-96 shrink-0 flex flex-col min-h-0 bg-card border-l border-border"
      style={{ width: rightPanelWidth }}
    >
      {/* Header */}
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          属性
        </span>
        <div className="flex items-center gap-1">
          <button
            className="p-1 rounded hover:bg-accent transition-colors"
            aria-label="宽屏展示"
            title="宽屏展示"
          >
            <Maximize2 className="w-3.5 h-3.5 text-muted-foreground" />
          </button>
          <button
            className="p-0.5 rounded transition-colors hover:bg-hover"
            onClick={toggleRightPanel}
            aria-label="关闭"
          >
            <X className="w-3.5 h-3.5 text-muted-foreground" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto min-h-0 p-3">
        {RightPanelComponent ? (
          <Suspense
            fallback={
              <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
                加载中...
              </div>
            }
          >
            <RightPanelComponent />
          </Suspense>
        ) : (
          <div className="flex flex-col items-center justify-center h-full gap-2">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-muted">
              <span className="text-xs text-muted-foreground">无详情</span>
            </div>
            <p className="text-xs text-muted-foreground">此模块暂无详情面板</p>
          </div>
        )}
      </div>
    </aside>
  );
}
