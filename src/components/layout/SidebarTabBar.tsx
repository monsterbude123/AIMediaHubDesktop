// src/components/layout/SidebarTabBar.tsx
// Sidebar 内部 Tab 标签栏

import type { SidebarTabDef } from '@shared/types/workbench';

interface SidebarTabBarProps {
  /** Tab 定义列表 */
  tabs: SidebarTabDef[];
  /** 当前活跃 Tab ID */
  activeTabId: string;
  /** Tab 切换回调 */
  onTabChange: (tabId: string) => void;
}

export default function SidebarTabBar({ tabs, activeTabId, onTabChange }: SidebarTabBarProps) {
  if (tabs.length === 0) return null;

  return (
    <div className="flex border-b border-border shrink-0" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={activeTabId === tab.id}
          onClick={() => onTabChange(tab.id)}
          className={`flex-1 px-3 py-2 text-xs font-medium transition-colors border-b-2 ${
            activeTabId === tab.id
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
