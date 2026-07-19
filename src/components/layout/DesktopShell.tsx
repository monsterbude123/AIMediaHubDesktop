// src/components/layout/DesktopShell.tsx
// 桌面端 Workbench 壳 (≥ 768px)
// Design §2 — DesktopShell 布局: TitleBar + WorkbenchLayout + BottomPanel + StatusBar
// 回归修复 (2026-07-09): 条件渲染顶部 global WorkbenchTabBar
//   - root.type === 'leaf'  → 显示顶部 global bar (无 leafScope, 跨 leaf 渲染)
//   - root.type === 'split' → 隐藏顶部 global bar, 每个 TabPane 自带 per-leaf bar

import { Suspense, lazy } from 'react';
import TitleBar from './TitleBar';
import StatusBar from './StatusBar';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';

// 懒加载重型组件
const ActivityBar = lazy(() => import('./ActivityBar'));
const Sidebar = lazy(() => import('./Sidebar'));
const WorkbenchArea = lazy(() => import('./WorkbenchArea'));
const WorkbenchTabBar = lazy(() => import('./WorkbenchTabBar'));
const BottomPanel = lazy(() => import('./BottomPanel'));
const ResizeHandle = lazy(() => import('./ResizeHandle'));

function DesktopShell() {
  const sidebarCollapsed = useLayoutStore((s) => s.sidebarCollapsed);
  const bottomPanelOpen = useLayoutStore((s) => s.bottomPanelOpen);
  const rightPanelOpen = useLayoutStore((s) => s.rightPanelOpen);
  const rightPanelWidth = useLayoutStore((s) => s.rightPanelWidth);
  const setSidebarWidth = useLayoutStore((s) => s.setSidebarWidth);
  const setBottomPanelHeight = useLayoutStore((s) => s.setBottomPanelHeight);
  // 回归修复 (2026-07-09): 订阅 root.type, 用于条件渲染顶部 global TabBar
  const rootType = useWorkbenchStore((s) => s.root.type);

  return (
    <div className="flex flex-col h-screen bg-background text-foreground overflow-hidden">
      {/* TitleBar */}
      <TitleBar />

      {/* 主内容区 */}
      <div className="flex flex-1 overflow-hidden">
        {/* ActivityBar — 固定 48px */}
        <Suspense fallback={<div className="w-12 border-r border-border bg-card" />}>
          <ActivityBar />
        </Suspense>

        {/* Sidebar + ResizeHandle */}
        <Suspense fallback={null}>
          <Sidebar />
        </Suspense>
        {!sidebarCollapsed && (
          <ResizeHandle
            direction="horizontal"
            onResize={(delta) => {
              // 实时从 store 获取最新宽度，避免闭包捕获旧值导致抖动
              const currentWidth = useLayoutStore.getState().sidebarWidth;
              setSidebarWidth(currentWidth + delta);
            }}
            minSize={200}
            maxSize={400}
          />
        )}

        {/* CenterArea: TabBar + WorkbenchArea */}
        <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
          {/* 回归修复 (2026-07-09): 条件渲染顶部 global TabBar
              - root.type === 'leaf'  → 顶部 global bar 跨所有 tabs 渲染
              - root.type === 'split' → 隐藏, 改由每个 TabPane 内部 per-leaf bar
              - 避免: split 模式下顶部 global bar + per-leaf bar 重复显示 */}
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

        {/* RightPanel + ResizeHandle (占位) */}
        {rightPanelOpen && (
          <>
            <ResizeHandle
              direction="horizontal"
              onResize={(delta) => {
                const store = useLayoutStore.getState();
                store.setRightPanelWidth(store.rightPanelWidth - delta);
              }}
              minSize={200}
              maxSize={400}
            />
            <div
              className="border-l border-border bg-card overflow-hidden"
              style={{ width: rightPanelWidth }}
            >
              <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
                RightPanel (Phase 1 占位)
              </div>
            </div>
          </>
        )}
      </div>

      {/* BottomPanel ResizeHandle */}
      {bottomPanelOpen && (
        <ResizeHandle
          direction="vertical"
          onResize={(delta) => {
            // 实时从 store 获取最新高度，避免闭包捕获旧值导致抖动
            const currentHeight = useLayoutStore.getState().bottomPanelHeight;
            setBottomPanelHeight(currentHeight - delta);
          }}
          minSize={120}
          maxSize={600}
        />
      )}

      {/* BottomPanel */}
      <Suspense fallback={null}>
        <BottomPanel />
      </Suspense>

      {/* StatusBar */}
      <StatusBar />
    </div>
  );
}

export default DesktopShell;
