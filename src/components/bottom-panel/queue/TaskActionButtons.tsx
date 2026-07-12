// src/components/bottom-panel/queue/TaskActionButtons.tsx
// 16-bottom-panel-queue: 单任务操作按钮组 (按状态动态显示)
// Authority: spec §S3 + §S4 + validation-rules.md §2.3
// 设计: 根据 status 渲染不同按钮 (INV-005: 取消中状态显示 disabled)

import type { Task, TaskStatus } from '@shared/types/task';

interface TaskActionButtonsProps {
  task: Task;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onViewResult?: (id: string) => void;
  onViewLog?: (id: string) => void;
}

interface ButtonSpec {
  key: string;
  label: string;
  testId: string;
  variant: 'default' | 'outline' | 'destructive' | 'ghost';
  onClick: () => void;
  disabled?: boolean;
}

/**
 * 根据状态生成按钮列表
 * 设计参考 spec §S3 + §S4 状态机操作矩阵
 */
function getButtons(
  task: Task,
  handlers: Pick<TaskActionButtonsProps, 'onCancel' | 'onRetry' | 'onViewResult' | 'onViewLog'>,
): ButtonSpec[] {
  const buttons: ButtonSpec[] = [];
  const { id, status, resultAssetId } = task;

  switch (status) {
    case 'pending':
      buttons.push({
        key: 'cancel',
        label: '取消',
        testId: `queue-row-cancel-${id}`,
        variant: 'ghost',
        onClick: () => handlers.onCancel(id),
      });
      break;
    case 'running':
      buttons.push({
        key: 'cancel',
        label: '取消',
        testId: `queue-row-cancel-${id}`,
        variant: 'ghost',
        onClick: () => handlers.onCancel(id),
      });
      break;
    case 'paused':
      buttons.push({
        key: 'retry',
        label: '重试',
        testId: `queue-row-retry-${id}`,
        variant: 'ghost',
        onClick: () => handlers.onRetry(id),
      });
      buttons.push({
        key: 'cancel',
        label: '取消',
        testId: `queue-row-cancel-${id}`,
        variant: 'ghost',
        onClick: () => handlers.onCancel(id),
      });
      break;
    case 'completed':
      if (resultAssetId && handlers.onViewResult) {
        buttons.push({
          key: 'view-result',
          label: '查看结果',
          testId: `queue-row-view-result-${id}`,
          variant: 'ghost',
          onClick: () => handlers.onViewResult!(id),
        });
      }
      if (handlers.onViewLog) {
        buttons.push({
          key: 'view-log',
          label: '查看日志',
          testId: `queue-row-view-log-${id}`,
          variant: 'ghost',
          onClick: () => handlers.onViewLog!(id),
        });
      }
      break;
    case 'failed':
      buttons.push({
        key: 'retry',
        label: '重试',
        testId: `queue-row-retry-${id}`,
        variant: 'ghost',
        onClick: () => handlers.onRetry(id),
      });
      if (handlers.onViewLog) {
        buttons.push({
          key: 'view-log',
          label: '查看日志',
          testId: `queue-row-view-log-${id}`,
          variant: 'ghost',
          onClick: () => handlers.onViewLog!(id),
        });
      }
      break;
    case 'cancelling':
      buttons.push({
        key: 'cancelling',
        label: '取消中…',
        testId: `queue-row-cancelling-${id}`,
        variant: 'ghost',
        onClick: () => {},
        disabled: true,
      });
      break;
    case 'cancelled':
      // 终态: 无操作按钮
      break;
  }
  return buttons;
}

const VARIANT_CLASS: Record<ButtonSpec['variant'], string> = {
  default: 'bg-primary text-primary-foreground hover:bg-primary/90',
  outline: 'border border-border text-foreground hover:bg-muted',
  destructive: 'text-destructive hover:bg-destructive/10',
  ghost: 'text-muted-foreground hover:text-foreground hover:bg-muted/50',
};

export default function TaskActionButtons({
  task,
  onCancel,
  onRetry,
  onViewResult,
  onViewLog,
}: TaskActionButtonsProps) {
  const buttons = getButtons(task, { onCancel, onRetry, onViewResult, onViewLog });
  if (buttons.length === 0) return null;
  return (
    <div
      data-testid={`queue-row-actions-${task.id}`}
      className="flex items-center gap-1 shrink-0"
    >
      {buttons.map((btn) => (
        <button
          key={btn.key}
          type="button"
          onClick={btn.onClick}
          disabled={btn.disabled}
          data-testid={btn.testId}
          className={`flex items-center h-5 px-2 text-[11px] rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            VARIANT_CLASS[btn.variant]
          }`}
        >
          {btn.label}
        </button>
      ))}
    </div>
  );
}

// 暴露给测试
export { getButtons };
export type { ButtonSpec };
export type { TaskStatus };
