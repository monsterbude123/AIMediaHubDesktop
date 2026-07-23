// src/components/layout/BottomPanelTabBar.tsx
// BottomPanel 顶部 Tab 标签栏
// 原型对齐: assets.html L607-616 / workbench.html L408-417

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
    <div className="flex items-end h-7 shrink-0 border-b px-2 gap-0 border-border" role="tablist">
      {TAB_CONFIG.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={activeTab === tab.id}
          onClick={() => onTabChange(tab.id)}
          className={`h-full flex items-center px-2.5 text-xs ${
            activeTab === tab.id
              ? 'border-b-2 -mb-px text-foreground border-primary'
              : 'text-muted-foreground'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
