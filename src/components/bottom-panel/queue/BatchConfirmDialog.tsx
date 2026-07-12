// src/components/bottom-panel/queue/BatchConfirmDialog.tsx
// 16-bottom-panel-queue: 批量操作确认对话框
// Authority: validation-rules.md §5.2
// 4 种批量操作 (暂停/取消/重试/清除) 共用

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export type BatchOpType = 'pause' | 'cancel' | 'retry' | 'clear';

interface BatchConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  operation: BatchOpType;
  count: number;
  onConfirm: () => void;
  onCancel?: () => void;
}

const OP_META: Record<BatchOpType, { title: string; desc: (n: number) => string; confirm: string }> = {
  pause: {
    title: '暂停运行中任务',
    desc: (n) => `确定暂停 ${n} 个运行中任务？暂停后可通过「重试」恢复。`,
    confirm: '暂停',
  },
  cancel: {
    title: '取消活跃任务',
    desc: (n) => `确定取消 ${n} 个活跃任务？此操作不可撤销。`,
    confirm: '取消任务',
  },
  retry: {
    title: '重试失败任务',
    desc: (n) => `重试 ${n} 个失败任务？任务将重新加入队列。`,
    confirm: '重试',
  },
  clear: {
    title: '清除已完成任务',
    desc: (n) => `确定清除 ${n} 个已完成/已取消任务？`,
    confirm: '清除',
  },
};

export default function BatchConfirmDialog({
  open,
  onOpenChange,
  operation,
  count,
  onConfirm,
  onCancel,
}: BatchConfirmDialogProps) {
  const meta = OP_META[operation];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="batch-confirm-dialog">
        <DialogHeader>
          <DialogTitle>{meta.title}</DialogTitle>
          <DialogDescription>{meta.desc(count)}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              onCancel?.();
              onOpenChange(false);
            }}
            data-testid="batch-confirm-cancel"
          >
            取消
          </Button>
          <Button
            variant={operation === 'cancel' || operation === 'clear' ? 'destructive' : 'default'}
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
            data-testid="batch-confirm-ok"
          >
            {meta.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
