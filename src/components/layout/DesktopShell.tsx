// DesktopShell — 桌面端 Workbench 壳
// 00-foundation: Store 读取集中于此，Props 注入子组件
// 原型对齐: ui-ux-logic.md §1

import { Suspense, lazy } from 'react';
import TitleBar from './TitleBar';
import StatusBar from './StatusBar';
import RightPanel from './RightPanel';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { useWorkbenchStore, selectActiveTabModuleId } from '@shared/stores/workbenchStore';
import { hasBottomPanelForModule } from './BottomPanel';

const ActivityBar = lazy(() => import('./ActivityBar'));
const Sidebar = lazy(() => import('./Sidebar'));
const WorkbenchArea = lazy(() => import('./WorkbenchArea'));
const WorkbenchTabBar = lazy(() => import('./WorkbenchTabBar'));
const BottomPanel = lazy(() => import('./BottomPanel'));
const ResizeHandle = lazy(() => import('./ResizeHandle'));

// ── 全局常量 ──

declare const __APP_VERSION__: string;
const APP_VERSION = (typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0').replace(
  /^v/,
  '',
);

function DesktopShell() {
  // ── Store 读取集中于此 ──
  const sidebarExpanded = useLayoutStore((s) => s.sidebarExpanded);
  const bottomPanelExpanded = useLayoutStore((s) => s.bottomPanelExpanded);
  const setSidebarWidth = useLayoutStore((s) => s.setSidebarWidth);
  const setBottomPanelHeight = useLayoutStore((s) => s.setBottomPanelHeight);
  const openCommandPalette = useLayoutStore((s) => s.openCommandPalette);
  const rootType = useWorkbenchStore((s) => s.root.type);
  const activeModuleId = useWorkbenchStore(selectActiveTabModuleId);
  const hasBottomPanel = hasBottomPanelForModule(activeModuleId);

  return (
    <div className="flex flex-col h-screen bg-background text-foreground overflow-hidden">
      {/* TitleBar — Props 注入 */}
      <TitleBar version={APP_VERSION} onSearchFocus={openCommandPalette} />

      {/* Main Area */}
      <div className="flex-1 flex min-h-0">
        {/* ActivityBar */}
        <Suspense fallback={<div className="w-12 border-r border-border bg-card" />}>
          <ActivityBar />
        </Suspense>

        {/* Sidebar */}
        <Suspense fallback={null}>
          <Sidebar />
        </Suspense>
        {sidebarExpanded && (
          <ResizeHandle
            direction="horizontal"
            onResize={(delta) => {
              const currentWidth = useLayoutStore.getState().sidebarWidth;
              setSidebarWidth(currentWidth + delta);
            }}
            minSize={200}
            maxSize={400}
          />
        )}

        {/* Center Area */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {rootType === 'leaf' && (
            <Suspense fallback={<div className="h-9 border-b border-border bg-card" />}>
              <WorkbenchTabBar />
            </Suspense>
          )}
          <Suspense
            fallback={
              <div className="flex-1 flex flex-col gap-4 p-8 animate-pulse">
                <div className="h-6 w-48 rounded bg-muted" />
                <div className="h-4 w-96 rounded bg-muted" />
                <div className="grid grid-cols-3 gap-4 mt-4">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div key={i} className="h-32 rounded-lg bg-muted" />
                  ))}
                </div>
              </div>
            }
          >
            <WorkbenchArea />
          </Suspense>
        </div>

        {/* RightPanel */}
        <Suspense fallback={null}>
          <RightPanel />
        </Suspense>
      </div>

      {/* BottomPanel — 按模块动态显示/隐藏 */}
      {bottomPanelExpanded && hasBottomPanel && (
        <ResizeHandle
          direction="vertical"
          onResize={(delta) => {
            const currentHeight = useLayoutStore.getState().bottomPanelHeight;
            setBottomPanelHeight(currentHeight - delta);
          }}
          minSize={120}
          maxSize={600}
        />
      )}
      {hasBottomPanel && (
        <Suspense fallback={null}>
          <BottomPanel />
        </Suspense>
      )}

      {/* StatusBar */}
      <StatusBar />
    </div>
  );
}

export default DesktopShell;
