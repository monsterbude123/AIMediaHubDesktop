// DiagnosticBottomTab — BottomPanel 诊断 Tab 内容
// Phase C5: 三个子 Tab: "实时日志" / "问题(N)" / "事件"

import { useState } from 'react';
import { Circle } from 'lucide-react';
import type { DiagnosticIssue } from '@/types/diagnostic';

export interface DiagnosticBottomTabProps {
  activeTab: string;
  tabs: Array<{ id: string; label: string; badge?: number }>;
  issues?: DiagnosticIssue[];
  onTabChange: (tabId: string) => void;
}

const LEVEL_ICON_CONFIG: Record<string, { color: string; label: string }> = {
  error: { color: 'text-destructive', label: 'ERROR' },
  warning: { color: 'text-[#F59E0B]', label: 'WARN' },
  info: { color: 'text-[#3B82F6]', label: 'INFO' },
};

const BADGE_COLOR_MAP: Record<string, string> = {
  error: '#EF4444',
  info: '#3B82F6',
};

export function DiagnosticBottomTab({
  activeTab,
  tabs,
  issues = [],
  onTabChange,
}: DiagnosticBottomTabProps) {
  const innerActive = activeTab || tabs[0]?.id || 'logs';

  const unresolvedCount = issues.filter((i) => !i.resolved).length;

  return (
    <div data-testid="diagnostic-bottom-tab" className="flex flex-col h-full">
      {/* 子 Tab Bar */}
      <div className="flex items-center h-8 border-b border-border-subtle shrink-0 px-2 gap-0" role="tablist">
        {tabs.map((tab) => {
          const isActive = tab.id === innerActive;
          const badgeCount = tab.id === 'issues' ? unresolvedCount : tab.badge;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`diag-tab-${tab.id}`}
              onClick={() => onTabChange(tab.id)}
              className={`flex items-center gap-1 h-full px-2.5 text-xs transition-colors ${
                isActive
                  ? 'text-foreground border-b-2 -mb-px border-primary'
                  : 'text-muted-foreground'
              }`}
            >
              {tab.label}
              {badgeCount !== undefined && badgeCount > 0 && (
                <span
                  data-testid={`diag-tab-badge-${tab.id}`}
                  className={`text-[10px] px-1.5 rounded-full leading-none text-white ${
                    tab.id === 'issues' ? 'bg-[#EF4444]' : 'bg-[#3B82F6]'
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 内容区 */}
      <div className="flex-1 overflow-y-auto min-h-0 p-2">
        {/* 实时日志 Tab */}
        {innerActive === 'logs' && (
          <div
            data-testid="diag-tab-content-logs"
            className="text-[11px] font-mono space-y-0.5"
          >
            <p className="text-muted-foreground text-xs">日志流区域（SSE 集成）</p>
          </div>
        )}

        {/* 问题 Tab */}
        {innerActive === 'issues' && (
          <div
            data-testid="diag-tab-content-issues"
            className="space-y-1"
          >
            {issues.length === 0 ? (
              <div className="flex items-center justify-center py-8">
                <span className="text-xs text-muted-foreground">暂无诊断问题</span>
              </div>
            ) : (
              [...issues]
                .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                .map((issue) => {
                  const levelConfig = LEVEL_ICON_CONFIG[issue.level] ?? LEVEL_ICON_CONFIG.info;
                  return (
                    <div
                      key={issue.id}
                      data-testid={`diag-issue-row-${issue.id}`}
                      data-resolved={issue.resolved}
                      className={`flex items-start gap-2 px-2 py-1.5 rounded text-xs ${
                        issue.resolved ? 'opacity-50' : ''
                      }`}
                    >
                      <Circle
                        className={`w-2 h-2 mt-0.5 shrink-0 fill-current ${levelConfig.color}`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono text-muted-foreground">
                            {new Date(issue.timestamp).toLocaleTimeString()}
                          </span>
                          <span className={`text-[10px] ${levelConfig.color}`}>
                            {levelConfig.label}
                          </span>
                          {issue.code !== undefined && (
                            <span className="text-[10px] text-muted-foreground">
                              [{issue.code}]
                            </span>
                          )}
                        </div>
                        <p className="truncate text-foreground">{issue.description}</p>
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        )}

        {/* 事件 Tab */}
        {innerActive === 'events' && (
          <div
            data-testid="diag-tab-content-events"
            className="space-y-1"
          >
            <p className="text-xs text-muted-foreground">诊断生命周期事件</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default DiagnosticBottomTab;
