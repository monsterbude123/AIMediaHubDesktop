// src/components/bottom-panel/queue/QueueRow.tsx
// 16-bottom-panel-queue: 单行渲染 (5 emoji + 进度条 + 操作按钮)
// Authority: spec §S1 + §S3 + §S4 + prototypes/queue-view.md §3
// 5 emoji 映射: ⏳/🔄/⏸/✅/❌ (+ 🚫/⟳)

import type { Task, TaskStatus } from '@shared/types/task';
import { getStatusEmoji } from '@shared/validators/task';
import ProgressBar from './ProgressBar';
import TaskActionButtons from './TaskActionButtons';

interface QueueRowProps {
  task: Task;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onViewResult?: (id: string) => void;
  onViewLog?: (id: string) => void;
}

// 状态对应的视觉修饰 (opacity + border)
const STATUS_VISUAL: Record<TaskStatus, string> = {
  pending: 'opacity-60',
  running: '',
  paused: 'opacity-70',
  completed: 'opacity-70',
  failed: 'border-l-2 border-l-red-500',
  cancelled: 'line-through opacity-50',
  cancelling: 'bg-muted/30',
};

export default function QueueRow({
  task,
  onCancel,
  onRetry,
  onViewResult,
  onViewLog,
}: QueueRowProps) {
  const visual = STATUS_VISUAL[task.status];
  const pendingLabel =
    task.status === 'pending' && task.queuePosition !== undefined
      ? `排队 #${task.queuePosition}`
      : null;

  return (
    <tr
      data-testid="queue-row"
      data-task-id={task.id}
      data-status={task.status}
      className={`border-b border-border/50 hover:bg-muted/30 transition-colors ${visual}`}
    >
      {/* 状态 emoji */}
      <td className="py-1.5 px-2 w-8 text-center text-sm" title={task.status}>
        {getStatusEmoji(task.status)}
      </td>

      {/* 任务名 + 错误信息 */}
      <td className="py-1.5 px-2 text-xs text-foreground/90 max-w-0">
        <div className="block truncate" title={task.name}>
          {task.name}
        </div>
        {task.status === 'failed' && task.errorMessage && (
          <div
            className="text-[10px] text-red-400 truncate"
            data-testid={`queue-row-error-${task.id}`}
            title={task.errorMessage}
          >
            {task.errorMessage}
          </div>
        )}
        {pendingLabel && (
          <div className="text-[10px] text-muted-foreground">{pendingLabel}</div>
        )}
      </td>

      {/* 模型 */}
      <td className="py-1.5 px-2 text-xs text-muted-foreground whitespace-nowrap w-24">
        {task.model}
      </td>

      {/* 进度条 */}
      <td className="py-1.5 px-2 w-32">
        <ProgressBar status={task.status} progress={task.progress} />
        <div className="text-[10px] text-muted-foreground mt-0.5 text-right">
          {Math.max(0, Math.min(100, task.progress))}%
        </div>
      </td>

      {/* 操作按钮 */}
      <td className="py-1.5 px-2 text-right">
        <TaskActionButtons
          task={task}
          onCancel={onCancel}
          onRetry={onRetry}
          onViewResult={onViewResult}
          onViewLog={onViewLog}
        />
      </td>
    </tr>
  );
}
