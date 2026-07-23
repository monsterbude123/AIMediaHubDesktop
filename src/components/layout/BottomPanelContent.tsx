// src/components/layout/BottomPanelContent.tsx
// BottomPanel 内容区域 — 根据活跃 Tab 渲染对应组件
// 12-bottom-panel-logs: logs Tab 接入真实 LogsView（替换原 LogsPlaceholder）
// 15-bottom-panel-problems: problems Tab 接入 BottomPanelProblemsView（替换原 ProblemsPlaceholder）
// 16-bottom-panel-queue: queue Tab 接入 BottomPanelQueueView（替换原 QueuePlaceholder）
// 13/14 各自替换对应占位
// 原型对齐: assets.html L617-632 / workbench.html L418-436

import type { BottomPanelTab } from '@shared/types/workbench';
import { LogsView } from '@/components/bottom-panel/logs';
import BottomPanelProblemsView from '@/components/bottom-panel/BottomPanelProblemsView';
import BottomPanelQueueView from '@/components/bottom-panel/queue/BottomPanelQueueView';

interface BottomPanelContentProps {
  activeTab: BottomPanelTab;
}

export default function BottomPanelContent({ activeTab }: BottomPanelContentProps) {
  return (
    <div
      className="flex-1 overflow-y-auto min-h-0 px-3 py-1.5 bg-background"
      data-scroll-region="bottom-panel"
    >
      {activeTab === 'logs' && <LogsView />}
      {activeTab === 'terminal' && <TerminalPlaceholder />}
      {activeTab === 'output' && <OutputPlaceholder />}
      {activeTab === 'problems' && <BottomPanelProblemsView />}
      {activeTab === 'queue' && <BottomPanelQueueView />}
      {activeTab === 'notifications' && <NotificationsPlaceholder />}
      {activeTab === 'events' && <EventsPlaceholder />}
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

function NotificationsPlaceholder() {
  return (
    <div className="flex gap-2">
      <span className="shrink-0 text-muted-foreground">14:32:01</span>
      <span className="text-state-info">[NOTICE]</span>
      <span className="text-subtle-foreground">插件 metadata-extractor 已更新到 v2.1.0</span>
    </div>
  );
}

function EventsPlaceholder() {
  return (
    <div className="flex gap-2">
      <span className="shrink-0 text-muted-foreground">16:45:35</span>
      <span className="text-state-info">[EVENT]</span>
      <span className="text-subtle-foreground">服务健康检查完成 — 5/6 正常</span>
    </div>
  );
}
