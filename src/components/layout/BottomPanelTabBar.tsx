// src/components/layout/BottomPanelTabBar.tsx
// BottomPanel 顶部 Tab 标签栏

import type { BottomPanelTab as BottomPanelTabType } from '@shared/types/workbench';

const TAB_CONFIG: { id: BottomPanelTabType; label: string }[] = [
  { id: 'logs', label: '日志' },
  { id: 'terminal', label: '终端' },
  { id: 'output', label: '输出' },
  { id: 'problems', label: '问题' },
  { id: 'queue', label: '队列' },
];

interface BottomPanelTabBarProps {
  activeTab: BottomPanelTabType;
  onTabChange: (tab: BottomPanelTabType) => void;
}

export default function BottomPanelTabBar({ activeTab, onTabChange }: BottomPanelTabBarProps) {
  return (
    <div className="flex items-center border-b border-border shrink-0" role="tablist">
      {TAB_CONFIG.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={activeTab === tab.id}
          onClick={() => onTabChange(tab.id)}
          className={`px-3 py-1.5 text-xs font-medium transition-colors border-b-2 ${
            activeTab === tab.id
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
