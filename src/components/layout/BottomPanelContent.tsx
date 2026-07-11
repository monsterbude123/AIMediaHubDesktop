// src/components/layout/BottomPanelContent.tsx
// BottomPanel 内容区域 — 根据活跃 Tab 渲染对应占位组件

import type { BottomPanelTab } from '@shared/types/workbench';

interface BottomPanelContentProps {
  activeTab: BottomPanelTab;
}

export default function BottomPanelContent({ activeTab }: BottomPanelContentProps) {
  return (
    <div className="flex-1 overflow-auto p-4">
      {activeTab === 'logs' && <LogsPlaceholder />}
      {activeTab === 'terminal' && <TerminalPlaceholder />}
      {activeTab === 'output' && <OutputPlaceholder />}
      {activeTab === 'problems' && <ProblemsPlaceholder />}
      {activeTab === 'queue' && <QueuePlaceholder />}
    </div>
  );
}

// ── 占位组件 ──

function LogsPlaceholder() {
  return (
    <div className="text-xs text-muted-foreground font-mono space-y-1">
      <p className="text-green-400">[12:00:01] INFO  系统启动完成</p>
      <p className="text-muted-foreground">[12:00:02] DEBUG 加载配置文件...</p>
      <p className="text-muted-foreground">[12:00:03] INFO  连接存储挂载点: /mnt/assets</p>
      <p className="text-yellow-400">[12:00:05] WARN  检测到低磁盘空间: 15% 剩余</p>
      <p className="text-muted-foreground">[12:00:10] INFO  模块注册: assets, ai-services</p>
      <p className="text-xs text-muted-foreground/60 mt-4 italic">
        日志功能预留 — Phase 2 实现虚拟滚动
      </p>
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

function ProblemsPlaceholder() {
  return (
    <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
      <p>⚠ 未检测到问题 — 诊断问题列表预留</p>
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
