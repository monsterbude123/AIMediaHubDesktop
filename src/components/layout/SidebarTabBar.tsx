// SidebarTabBar — 侧边栏 Tab 标签栏
// 完全对齐原型: assets.html L249-258

import type { SidebarTabDef } from '@shared/types/workbench';
import { getIcon } from '@shared/icons';

interface SidebarTabBarProps {
  tabs: SidebarTabDef[];
  activeTabId: string;
  onTabChange: (tabId: string) => void;
}

export default function SidebarTabBar({ tabs, activeTabId, onTabChange }: SidebarTabBarProps) {
  if (tabs.length === 0) return null;

  return (
    <div className="flex shrink-0 border-b border-border">
      {tabs.map((tab) => {
        const isActive = tab.id === activeTabId;
        const Icon = getIcon(tab.icon);
        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`flex-1 h-7 text-xs flex items-center justify-center gap-1 transition-colors ${
              isActive
                ? 'font-medium text-foreground border-b-2 border-primary'
                : 'text-muted-foreground'
            }`}
          >
            {Icon && <Icon className="w-3 h-3" />}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
