// BottomPanel — 底部面板
// Phase 2: Props 化 — expanded, height, activeTab, tabs, onToggle, onSetHeight, onSetActiveTab
// 原型对齐: contract component-props.md §4

import { ChevronDown } from 'lucide-react';

interface BottomTabDef {
  id: string;
  label: string;
  badge?: { count: number; variant: 'error' | 'info' };
}

export interface BottomPanelProps {
  expanded: boolean;
  height: number;
  activeTab: string;
  tabs: BottomTabDef[];
  onToggle: () => void;
  onSetHeight: (height: number) => void;
  onSetActiveTab: (tabId: string) => void;
}

export default function BottomPanel({
  expanded,
  height,
  activeTab,
  tabs,
  onToggle,
  onSetActiveTab,
}: BottomPanelProps) {
  return (
    <div
      data-testid="bottom-panel"
      className="shrink-0 flex flex-col bg-card border-t border-border"
      style={{ height: expanded ? `${height}px` : undefined }}
    >
      {/* Header with Tabs and Collapse */}
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border-subtle">
        {/* Tab buttons */}
        <div className="flex items-end h-full gap-0" role="tablist">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-testid={`bottom-panel-tab-${tab.id}`}
                aria-selected={isActive}
                onClick={() => onSetActiveTab(tab.id)}
                className={`h-full flex items-center gap-1 px-2.5 text-xs transition-colors relative ${
                  isActive
                    ? 'text-foreground border-b-2 -mb-px border-primary'
                    : 'text-muted-foreground'
                }`}
              >
                {tab.label}
                {tab.badge && (
                  <span
                    className={`text-[10px] px-1.5 rounded-full leading-none text-white ${
                      tab.badge.variant === 'error' ? 'bg-[#EF4444]' : 'bg-[#3B82F6]'
                    }`}
                  >
                    {tab.badge.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Collapse button */}
        <button
          type="button"
          data-testid="bottom-panel-toggle"
          onClick={onToggle}
          className="p-0.5 rounded transition-colors hover:bg-hover text-muted-foreground"
          aria-label="折叠面板"
        >
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {/* Content — only when expanded */}
      {expanded && (
        <div className="flex-1 overflow-y-auto min-h-0 p-2">
          {activeTab === 'logs' && (
            <p className="text-xs text-muted-foreground">日志输出区域</p>
          )}
          {activeTab === 'terminal' && (
            <p className="text-xs text-muted-foreground">终端区域</p>
          )}
          {activeTab === 'output' && (
            <p className="text-xs text-muted-foreground">输出面板预留</p>
          )}
          {activeTab === 'problems' && (
            <p className="text-xs text-muted-foreground">问题列表区域</p>
          )}
          {activeTab === 'queue' && (
            <p className="text-xs text-muted-foreground">任务队列区域</p>
          )}
        </div>
      )}
    </div>
  );
}
