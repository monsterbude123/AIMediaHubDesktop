// src/components/layout/BottomPanelContent.tsx
// BottomPanel 内容区域 — 根据活跃 Tab 渲染对应组件
// 12-bottom-panel-logs: logs Tab 接入真实 LogsView（替换原 LogsPlaceholder）
// 15-bottom-panel-problems: problems Tab 接入 BottomPanelProblemsView（替换原 ProblemsPlaceholder）
// 16-bottom-panel-queue: queue Tab 接入 BottomPanelQueueView（替换原 QueuePlaceholder）
// 13/14 各自替换对应占位

import type { BottomPanelTab } from '@shared/types/workbench';
import { LogsView } from '@/components/bottom-panel/logs';
import BottomPanelProblemsView from '@/components/bottom-panel/BottomPanelProblemsView';
import BottomPanelQueueView from '@/components/bottom-panel/queue/BottomPanelQueueView';

interface BottomPanelContentProps {
  activeTab: BottomPanelTab;
}

export default function BottomPanelContent({ activeTab }: BottomPanelContentProps) {
  return (
    <div className="flex-1 overflow-hidden p-0 h-full">
      {activeTab === 'logs' && <LogsView />}
      {activeTab === 'terminal' && <TerminalPlaceholder />}
      {activeTab === 'output' && <OutputPlaceholder />}
      {activeTab === 'problems' && <BottomPanelProblemsView />}
      {activeTab === 'queue' && <BottomPanelQueueView />}
    </div>
  );
}

function TerminalPlaceholder() {
  return (
    <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
      <p>终端功能预留 — Phase 2 实现</p>
    </div>
  );
}

function OutputPlaceholder() {
  return (
    <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
      <p>输出面板预留</p>
    </div>
  );
}
