// ActivityBar — 模块图标栏 (48px / w-12)
// 完全对齐原型: workbench.html L227-255, assets.html L221-241

import { useShallow } from 'zustand/shallow';
import { useModuleRegistryStore, selectOrderedModules } from '@shared/stores/moduleRegistryStore';
import { useWorkbenchStore, selectActiveTabModuleId } from '@shared/stores/workbenchStore';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { useAppConfigStore, selectDiagnosticEnabled } from '@shared/stores/appConfigStore';
import type { ModuleDef } from '@shared/types/workbench';
import {
  FolderOpen,
  Bot,
  ListTodo,
  Tags,
  Puzzle,
  Cpu,
  Activity,
  Settings,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  FolderOpen,
  Bot,
  ListTodo,
  Tags,
  Puzzle,
  Cpu,
  Activity,
  Settings,
};

export default function ActivityBar() {
  const allModules = useModuleRegistryStore(useShallow(selectOrderedModules));
  const diagnosticEnabled = useAppConfigStore(selectDiagnosticEnabled);

  const modules = diagnosticEnabled
    ? allModules.filter((m) => m.id !== 'system-settings')
    : allModules.filter((m) => m.id !== 'diagnostic' && m.id !== 'system-settings');

  const activeModuleId = useWorkbenchStore(selectActiveTabModuleId);
  const openModule = useWorkbenchStore((s) => s.openModule);
  const toggleSidebar = useLayoutStore((s) => s.toggleSidebar);
  const sidebarExpanded = useLayoutStore((s) => s.sidebarExpanded);

  const handleClick = (module: ModuleDef) => {
    if (activeModuleId === module.id && sidebarExpanded) {
      toggleSidebar();
      return;
    }
    openModule(module.id);
    if (!sidebarExpanded) {
      toggleSidebar();
    }
  };

  const handleSettingsClick = () => {
    openModule('system-settings');
    if (!sidebarExpanded) {
      toggleSidebar();
    }
  };

  return (
    <nav
      className="w-12 shrink-0 flex flex-col items-center py-1.5 gap-0.5 border-r bg-card border-border"
      role="navigation"
      aria-label="模块导航"
    >
      {modules.map((mod) => (
        <ActivityBarIcon
          key={mod.id}
          module={mod}
          isActive={activeModuleId === mod.id}
          onClick={() => handleClick(mod)}
        />
      ))}

      <div className="flex-1" />
      <div className="w-8 my-1 h-px bg-border" />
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
    </nav>
  );
}

function ActivityBarIcon({
  module,
  isActive,
  onClick,
}: {
  module: ModuleDef;
  isActive: boolean;
  onClick: () => void;
}) {
  const Icon = ICON_MAP[module.icon];

  return (
    <button
      onClick={onClick}
      className={`w-12 h-12 flex items-center justify-center relative transition-colors duration-150 ${
        isActive
          ? 'text-primary bg-hover'
          : 'text-muted-foreground hover:bg-hover'
      }`}
      aria-label={module.name}
      aria-current={isActive ? 'true' : undefined}
    >
      {isActive && (
        <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-primary" />
      )}
      {Icon ? <Icon className="w-5 h-5" /> : <span className="text-xs">{module.name[0]}</span>}
    </button>
  );
}
