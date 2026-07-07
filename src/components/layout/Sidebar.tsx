// src/components/layout/Sidebar.tsx
// Sidebar — 模块抽屉容器 (重构自导航栏)
// Design §2 — 从 moduleRegistryStore + workbenchStore 获取活跃模块的 sidebarTabs

import { useMemo, useCallback } from 'react';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import { useWorkbenchStore, selectActiveTabModuleId } from '@shared/stores/workbenchStore';
import { usePanelStore } from '@shared/stores/panelStore';
import SidebarHeader from './SidebarHeader';
import SidebarTabBar from './SidebarTabBar';
import SidebarContent from './SidebarContent';

export default function Sidebar() {
  const sidebarWidth = useLayoutStore((s) => s.sidebarWidth);
  const sidebarCollapsed = useLayoutStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useLayoutStore((s) => s.toggleSidebar);

  const activeModuleId = useWorkbenchStore(selectActiveTabModuleId);
  const moduleDef = useModuleRegistryStore((s) =>
    activeModuleId ? s.modules.get(activeModuleId) : undefined
  );

  const activeSidebarTabByModule = usePanelStore((s) => s.activeSidebarTabByModule);
  const setActiveSidebarTab = usePanelStore((s) => s.setActiveSidebarTab);

  // 当前模块的 sidebarTabs
  const sidebarTabs = moduleDef?.sidebarTabs ?? [];

  // 活跃 Tab ID
  const activeTabId = useMemo(() => {
    if (!activeModuleId) return '';
    // 优先使用已记录的 Tab，否则取第一个
    return (
      activeSidebarTabByModule[activeModuleId] ?? sidebarTabs[0]?.id ?? ''
    );
  }, [activeModuleId, activeSidebarTabByModule, sidebarTabs]);

  const handleTabChange = useCallback(
    (tabId: string) => {
      if (activeModuleId) {
        setActiveSidebarTab(activeModuleId, tabId);
      }
    },
    [activeModuleId, setActiveSidebarTab]
  );

  const handleCollapse = useCallback(() => {
    toggleSidebar();
  }, [toggleSidebar]);

  // 当前活跃的 SidebarTabDef
  const activeTabDef = sidebarTabs.find((t) => t.id === activeTabId);

  // 无侧边栏 tabs 时完全隐藏
  const hasNoSidebarTabs = sidebarTabs.length === 0;

  return (
    <aside
      className="border-r border-border bg-card flex flex-col overflow-hidden transition-[width] duration-200 ease-out shrink-0"
      style={{ width: sidebarCollapsed ? 0 : sidebarWidth }}
      role="complementary"
      aria-label="侧边栏"
    >
      {!sidebarCollapsed && !hasNoSidebarTabs && (
        <>
          {/* 头部 */}
          <SidebarHeader
            title={moduleDef?.name ?? '侧边栏'}
            onCollapse={handleCollapse}
          />

          {/* Tab 标签栏 */}
          {sidebarTabs.length > 0 && (
            <SidebarTabBar
              tabs={sidebarTabs}
              activeTabId={activeTabId}
              onTabChange={handleTabChange}
            />
          )}

          {/* 内容 */}
          <SidebarContent
            component={activeTabDef?.component}
          />
        </>
      )}
    </aside>
  );
}
