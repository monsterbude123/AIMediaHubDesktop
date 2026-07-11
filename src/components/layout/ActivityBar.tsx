// src/components/layout/ActivityBar.tsx
// ActivityBar — 模块图标栏 (48px 宽)
// Design §2 — 订阅 moduleRegistryStore.modules + workbenchStore (activeTab.moduleId)
// C12 (2026-07-07): 订阅 useAppConfigStore.ui.diagnosticModuleEnabled → diagnostic 模块按需显隐
// C13 (2026-07-07): 底部追加齿轮入口 → workbenchStore.openModule('system-settings')

import { useState, useCallback, useEffect, useRef } from 'react';
import { useShallow } from 'zustand/shallow';
import { useModuleRegistryStore, selectOrderedModules } from '@shared/stores/moduleRegistryStore';
import { useWorkbenchStore, selectActiveTabModuleId } from '@shared/stores/workbenchStore';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { useAppConfigStore, selectDiagnosticEnabled } from '@shared/stores/appConfigStore';
import type { ModuleDef } from '@shared/types/workbench';
import { getIcon } from '@shared/icons';

export default function ActivityBar() {
  const allModules = useModuleRegistryStore(useShallow(selectOrderedModules));
  // C12: 订阅 diagnostic 开关；关闭时从列表中过滤掉 diagnostic 模块
  const diagnosticEnabled = useAppConfigStore(selectDiagnosticEnabled);

  // C13: 过滤 system-settings（不从主列表渲染，由底部齿轮独立触发）
  const modules = diagnosticEnabled
    ? allModules.filter((m) => m.id !== 'system-settings')
    : allModules.filter((m) => m.id !== 'diagnostic' && m.id !== 'system-settings');

  const activeModuleId = useWorkbenchStore(selectActiveTabModuleId);
  const openModule = useWorkbenchStore((s) => s.openModule);
  const toggleSidebar = useLayoutStore((s) => s.toggleSidebar);
  const sidebarCollapsed = useLayoutStore((s) => s.sidebarCollapsed);

  const handleClick = useCallback(
    (module: ModuleDef) => {
      // 如果当前模块已活跃且 Sidebar 未折叠 → 折叠 Sidebar
      if (activeModuleId === module.id && !sidebarCollapsed) {
        toggleSidebar();
        return;
      }
      // 否则打开模块 + 展开 Sidebar
      openModule(module.id);
      if (sidebarCollapsed) {
        toggleSidebar();
      }
    },
    [activeModuleId, sidebarCollapsed, openModule, toggleSidebar]
  );

  // C13: 齿轮入口 — 独立于模块列表，点击直接打开 system-settings
  const handleSettingsClick = useCallback(() => {
    openModule('system-settings');
    if (sidebarCollapsed) {
      toggleSidebar();
    }
  }, [openModule, sidebarCollapsed, toggleSidebar]);

  return (
    <div
      className="flex flex-col border-r border-border bg-card shrink-0 overflow-y-auto"
      style={{ width: 48 }}
      role="navigation"
      aria-label="模块导航"
    >
      <div className="flex flex-col items-center py-2 gap-1">
        {modules.map((mod) => (
          <ActivityBarIcon
            key={mod.id}
            module={mod}
            isActive={activeModuleId === mod.id}
            onClick={() => handleClick(mod)}
          />
        ))}
      </div>

      {/* C13: 底部齿轮入口（始终可见，不受 diagnosticEnabled 影响） */}
      <div className="mt-auto flex flex-col items-center py-2 border-t border-border">
        <ActivityBarIcon
          module={{
            id: 'system-settings',
            name: '系统设置',
            icon: 'Settings',
            order: 999,
            component: () => null,
          }}
          isActive={activeModuleId === 'system-settings'}
          onClick={handleSettingsClick}
        />
      </div>
    </div>
  );
}

// ── ActivityBarIcon 子组件 ──

function ActivityBarIcon({
  module,
  isActive,
  onClick,
}: {
  module: ModuleDef;
  isActive: boolean;
  onClick: () => void;
}) {
  const [showTooltip, setShowTooltip] = useState(false);
  const tooltipTimer = useRef<ReturnType<typeof setTimeout>>(null);

  const Icon = getIcon(module.icon);

  const handleMouseEnter = useCallback(() => {
    tooltipTimer.current = setTimeout(() => setShowTooltip(true), 200);
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (tooltipTimer.current) {
      clearTimeout(tooltipTimer.current);
      tooltipTimer.current = null;
    }
    setShowTooltip(false);
  }, []);

  useEffect(() => {
    return () => {
      if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
    };
  }, []);

  return (
    <div className="relative">
      <button
        onClick={onClick}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`w-12 h-12 flex items-center justify-center transition-colors relative ${
          isActive
            ? 'text-primary'
            : 'text-muted-foreground hover:text-foreground hover:bg-accent'
        }`}
        aria-label={module.name}
        aria-current={isActive ? 'true' : undefined}
      >
        {/* 活跃指示器 — 蓝色左边框 */}
        {isActive && (
          <div className="absolute left-0 top-1 bottom-1 w-0.5 bg-primary rounded-r" />
        )}
        {Icon ? (
          <Icon className="w-5 h-5" />
        ) : (
          <span className="text-xs font-bold">{module.name[0]}</span>
        )}
      </button>

      {/* Tooltip */}
      {showTooltip && (
        <div
          className="absolute left-full ml-2 top-1/2 -translate-y-1/2 z-50 px-2 py-1 bg-popover text-popover-foreground text-xs rounded shadow-md whitespace-nowrap pointer-events-none"
        >
          {module.name}
        </div>
      )}
    </div>
  );
}
