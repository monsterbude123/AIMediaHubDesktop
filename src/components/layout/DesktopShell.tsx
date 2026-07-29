// DesktopShell — 桌面端 Workbench 壳
// Phase 2: Store 唯一注入点，所有子组件通过 Props 接收数据
// 原型对齐: contract component-props.md §1.1

import { Suspense, lazy } from 'react';
import { useShallow } from 'zustand/shallow';
import TitleBar from './TitleBar';
import StatusBar from './StatusBar';
import RightPanel from './RightPanel';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import { usePanelStore } from '@shared/stores/panelStore';
import type { BottomPanelTab } from '@shared/types/workbench';

const ActivityBar = lazy(() => import('./ActivityBar'));
const Sidebar = lazy(() => import('./Sidebar'));
const WorkbenchArea = lazy(() => import('./WorkbenchArea'));
const WorkbenchTabBar = lazy(() => import('./WorkbenchTabBar'));
const SystemSettingsPage = lazy(() => import('@/pages/SystemSettingsPage'));
const BottomPanel = lazy(() => import('./BottomPanel'));
const ResizeHandle = lazy(() => import('./ResizeHandle'));

// ── 全局常量 ──

function getAppVersion(): string {
  try {
    if (typeof __APP_VERSION__ !== 'undefined') return __APP_VERSION__.replace(/^v/, '');
  } catch {
    // ponytail: vitest define 注入在严格模式下可能不触发，fallback 到默认值
  }
  return '0.0.0';
}
const APP_VERSION = getAppVersion();

function DesktopShell() {
  // ── Store 读取集中于此 ──
  const sidebarExpanded = useLayoutStore((s) => s.sidebarExpanded);
  const sidebarWidth = useLayoutStore((s) => s.sidebarWidth);
  const rightPanelVisible = useLayoutStore((s) => s.rightPanelVisible);
  const rightPanelWidth = useLayoutStore((s) => s.rightPanelWidth);
  const bottomPanelExpanded = useLayoutStore((s) => s.bottomPanelExpanded);
  const bottomPanelHeight = useLayoutStore((s) => s.bottomPanelHeight);
  const breakpoint = useLayoutStore((s) => s.breakpoint);
  const activeModuleId = useLayoutStore((s) => s.activeModuleId);
  const openCommandPalette = useLayoutStore((s) => s.openCommandPalette);
  const setSidebarWidth = useLayoutStore((s) => s.setSidebarWidth);
  const setBottomPanelHeight = useLayoutStore((s) => s.setBottomPanelHeight);
  const activateModule = useLayoutStore((s) => s.activateModule);
  const toggleRightPanel = useLayoutStore((s) => s.toggleRightPanel);
  const toggleBottomPanel = useLayoutStore((s) => s.toggleBottomPanel);

  const isTablet = breakpoint === 'tablet';
  // Tablet: RightPanel 隐藏、分屏禁用（Sidebar 48px 图标模式为 Out of Scope）

  const rootType = useWorkbenchStore((s) => s.root.type);

  // ponytail: useShallow 避免 Array.from 每次返回新引用导致无限重渲染
  const modules = useModuleRegistryStore(
    useShallow((s) => Array.from(s.modules.values()))
  );
  const moduleDef = useModuleRegistryStore((s) =>
    activeModuleId ? s.modules.get(activeModuleId) : undefined
  );

  const selectedAsset = usePanelStore((s) => s.selectedAsset);
  const activeBottomPanelTab = usePanelStore((s) => s.activeBottomPanelTab);
  const setActiveBottomPanelTab = usePanelStore((s) => s.setActiveBottomPanelTab);

  // ── 派生数据 ──
  const sidebarTabs = moduleDef?.sidebarTabs ?? [];
  const moduleName = moduleDef?.name ?? '';

  const bottomTabs = [
    { id: 'logs', label: '日志' },
    { id: 'terminal', label: '终端' },
    { id: 'output', label: '输出' },
    { id: 'problems', label: '问题' },
    { id: 'queue', label: '队列' },
  ];

  const handleActivateModule = (id: string) => {
    activateModule(id);
    // F7 修复: system-settings 不创建 workbench tab(原型 settings.html 设计是覆盖式,不是 tab 形式)
    if (id === 'system-settings') return;
    // 同时打开 workbench Tab
    useWorkbenchStore.getState().openModule(id);
  };

  return (
    <div data-testid="desktop-shell" className="flex flex-col h-screen bg-background text-foreground overflow-hidden">
      {/* TitleBar — Props 注入 */}
      <TitleBar version={APP_VERSION} onSearchFocus={openCommandPalette} />

      {/* Main Area */}
      <div className="flex-1 flex min-h-0">
        {/* ActivityBar — Props 注入 */}
        <Suspense fallback={<div className="w-12 border-r border-border bg-card" />}>
          <ActivityBar
            modules={modules}
            activeModuleId={activeModuleId}
            breakpoint={breakpoint}
            onActivate={handleActivateModule}
          />
        </Suspense>

        {/* Sidebar — Props 注入 */}
        {sidebarExpanded && (
          <Suspense fallback={null}>
            <Sidebar
              moduleId={activeModuleId}
              moduleName={moduleName}
              sidebarTabs={sidebarTabs}
              width={sidebarWidth}
              onResize={setSidebarWidth}
            />
          </Suspense>
        )}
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
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden" tabIndex={-1} data-testid="center-area">
          {/* F7 修复: system-settings 是特殊模块 — 原型 settings.html 设计是占据整个工作区(无 TabBar + 直接覆盖 WorkbenchArea) */}
          {activeModuleId === 'system-settings' ? (
            <Suspense
              fallback={
                <div className="flex-1 flex flex-col gap-4 p-8 animate-pulse">
                  <div className="h-6 w-48 rounded bg-muted" />
                  <div className="h-4 w-96 rounded bg-muted" />
                </div>
              }
            >
              <SystemSettingsPage />
            </Suspense>
          ) : (
            <>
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
                <WorkbenchArea splitDisabled={isTablet} />
              </Suspense>
            </>
          )}
        </div>

        {/* RightPanel — Props 注入 */}
        {!isTablet && (
        <Suspense fallback={null}>
          <RightPanel
            asset={selectedAsset}
            visible={rightPanelVisible}
            width={rightPanelWidth}
            onClose={toggleRightPanel}
            onResize={(_w) => {}} // ponytail: resize 由 ResizeHandle 统一管理
          />
        </Suspense>
        )}
      </div>

      {/* BottomPanel — 按模块动态显示/隐藏 */}
      {bottomPanelExpanded && (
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
      <Suspense fallback={null}>
        <BottomPanel
          expanded={bottomPanelExpanded}
          height={bottomPanelHeight}
          activeTab={activeBottomPanelTab}
          tabs={bottomTabs}
          onToggle={toggleBottomPanel}
          onSetHeight={setBottomPanelHeight}
          onSetActiveTab={(tabId) => setActiveBottomPanelTab(tabId as BottomPanelTab)}
        />
      </Suspense>

      {/* StatusBar — Props 注入 */}
      <StatusBar
        connectionStatus="connected"
        mountPoints={0}
        version={APP_VERSION}
      />
    </div>
  );
}

export default DesktopShell;
