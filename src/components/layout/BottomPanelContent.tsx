// src/components/layout/BottomPanelContent.tsx
// BottomPanel 内容区域 — 根据活跃 Tab 渲染对应组件
// 12-bottom-panel-logs: logs Tab 接入真实 LogsView（替换原 LogsPlaceholder）
// 15-bottom-panel-problems: problems Tab 接入 BottomPanelProblemsView（替换原 ProblemsPlaceholder）
// 13/14/16 各自替换对应占位

import type { BottomPanelTab } from '@shared/types/workbench';
import { LogsView } from '@/components/bottom-panel/logs';
import BottomPanelProblemsView from '@/components/bottom-panel/BottomPanelProblemsView';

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
      {activeTab === 'queue' && <QueuePlaceholder />}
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

function QueuePlaceholder() {
  return (
    <div className="text-xs text-muted-foreground">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-border text-left">
            <th className="py-1.5 px-2 font-medium">任务</th>
            <th className="py-1.5 px-2 font-medium">状态</th>
            <th className="py-1.5 px-2 font-medium">进度</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-border/50">
            <td className="py-1 px-2">示例任务 #1</td>
            <td className="py-1 px-2 text-yellow-400">等待中</td>
            <td className="py-1 px-2">—</td>
          </tr>
          <tr>
            <td className="py-1 px-2">示例任务 #2</td>
            <td className="py-1 px-2 text-green-400">已完成</td>
            <td className="py-1 px-2">100%</td>
          </tr>
        </tbody>
      </table>
      <p className="text-xs text-muted-foreground/60 mt-4 italic">
        任务队列表格预留 — 后续 change 实现
      </p>
    </div>
  );
}
