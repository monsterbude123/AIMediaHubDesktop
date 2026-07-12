// src/components/bottom-panel/queue/ProgressBar.tsx
// 16-bottom-panel-queue: 进度条组件
// Authority: spec §S1 + §S4 + prototypes/queue-view.md
// 7 状态颜色映射: pending=灰 / running=蓝 / paused=黄 / completed=绿 / failed=红 / cancelled=灰 / cancelling=灰

import type { TaskStatus } from '@shared/types/task';
import { clampProgress } from '@shared/validators/task';

interface ProgressBarProps {
  status: TaskStatus;
  progress: number;
}

const STATUS_BAR_COLOR: Record<TaskStatus, string> = {
  pending: 'bg-muted-foreground/40',
  running: 'bg-blue-500',
  paused: 'bg-yellow-500',
  completed: 'bg-green-500',
  failed: 'bg-red-500',
  cancelled: 'bg-muted-foreground/30',
  cancelling: 'bg-muted-foreground/50',
};

export default function ProgressBar({ status, progress }: ProgressBarProps) {
  const pct = clampProgress(progress);
  const color = STATUS_BAR_COLOR[status];
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      data-testid="queue-progress-bar"
      data-status={status}
      className="relative h-1.5 w-full bg-muted/40 rounded overflow-hidden"
    >
      <div
        className={`h-full ${color} transition-all duration-200`}
        style={{ width: `${pct}%` }}
        data-testid="queue-progress-fill"
      />
    </div>
  );
}
