// src/modules/tasks/TaskDetailPanel.tsx
// RightPanel: 任务详情 (26-ui-redesign F3: B→A 升级)

import {
  Loader, CheckCircle2, XCircle, PauseCircle,
} from 'lucide-react';
import { useTaskStore, type Task } from '@shared/stores/taskStore';

function getStatusColor(status: string) {
  switch (status) {
    case 'running': return { text: 'text-state-info', bg: 'bg-state-info/10' };
    case 'completed': return { text: 'text-state-success', bg: 'bg-state-success/10' };
    case 'failed': return { text: 'text-state-error', bg: 'bg-state-error/10' };
    case 'paused': return { text: 'text-state-warning', bg: 'bg-state-warning/10' };
    default: return { text: 'text-muted-foreground', bg: 'bg-muted' };
  }
}

function getStatusText(status: string) {
  switch (status) {
    case 'running': return '进行中';
    case 'queued': return '排队中';
    case 'completed': return '已完成';
    case 'failed': return '失败';
    case 'paused': return '已暂停';
    default: return status;
  }
}

function CircularProgress({ pct }: { pct: number }) {
  const r = 34;
  const c = 2 * Math.PI * r; // ≈213.6
  const offset = c - (pct / 100) * c;
  return (
    <div className="w-20 h-20 relative">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 80 80">
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="6" className="stroke-muted" />
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="6" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={offset}
          className="stroke-primary transition-[stroke-dashoffset] duration-700" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-lg font-bold text-primary">{pct}%</span>
      </div>
    </div>
  );
}

function TaskDetail({ task }: { task: Task }) {
  const StatusIconComp =
    task.status === 'running' ? Loader
    : task.status === 'completed' ? CheckCircle2
    : task.status === 'failed' ? XCircle
    : PauseCircle;
  const colors = getStatusColor(task.status);

  return (
    <div className="flex flex-col h-full">
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border">
        <span className="text-xs font-semibold text-foreground">任务详情</span>
        <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent">
          <XCircle className="w-3.5 h-3.5 text-muted-foreground" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-4" data-scroll-region="primary">
        <div>
          <h3 className="text-sm font-medium text-foreground">{task.title}</h3>
          <div className="flex items-center gap-1.5 mt-1">
            <StatusIconComp className={`w-3.5 h-3.5 ${colors.text} ${task.status === 'running' ? 'animate-spin' : ''}`} />
            <span className={`text-xs ${colors.text}`}>{getStatusText(task.status)}</span>
          </div>
        </div>
        <div className="h-40 bg-muted rounded-lg flex items-center justify-center border border-border-subtle">
          <span className="text-xs text-muted-foreground">
            {task.status === 'completed' ? '输出预览区域' : '生成中...'}
          </span>
        </div>
        <div>
          <h4 className="text-[11px] text-muted-foreground mb-2">基本信息</h4>
          <div className="space-y-1.5">
            {[
              ['ID', task.id], ['状态', getStatusText(task.status)], ['类型', task.type],
              ['Provider', task.provider], ...(task.model ? [['模型', task.model] as [string, string]] : []),
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between text-xs">
                <span className="text-muted-foreground w-20">{label}</span>
                <span className="text-foreground flex-1 text-right truncate">{value}</span>
              </div>
            ))}
          </div>
        </div>
        {task.prompt && (
          <div>
            <h4 className="text-[11px] text-muted-foreground mb-2">提示词</h4>
            <div className="p-2 rounded bg-muted border border-border-subtle">
              <p className="text-xs text-foreground leading-relaxed">{task.prompt}</p>
            </div>
          </div>
        )}
        <div className="flex justify-center py-2">
          <CircularProgress pct={task.progress} />
        </div>
        {task.error && (
          <div>
            <h4 className="text-[11px] text-muted-foreground mb-2">错误信息</h4>
            <div className="p-2 rounded bg-state-error/10 border border-state-error/30">
              <p className="text-xs text-state-error">{task.error}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TaskDetailPanel() {
  const tasks = useTaskStore((s) => s.tasks);
  const selectedTaskId = useTaskStore((s) => s.selectedTaskId);
  const task = tasks.find((t) => t.id === selectedTaskId) ?? null;

  if (!task) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <p className="text-xs text-muted-foreground">请选择一个任务</p>
      </div>
    );
  }

  return <TaskDetail task={task} />;
}
