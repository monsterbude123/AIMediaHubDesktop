// src/components/assets/BatchDeleteDialog.tsx
// 批量删除确认对话框

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { AlertTriangle } from 'lucide-react';

interface BatchDeleteDialogProps {
  open: boolean;
  count: number;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

export function BatchDeleteDialog({
  open,
  count,
  onConfirm,
  onCancel,
  loading = false,
}: BatchDeleteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onCancel(); }}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-red-500/10">
              <AlertTriangle className="w-5 h-5 text-red-400" />
            </div>
            <DialogTitle>确认删除</DialogTitle>
          </div>
        </DialogHeader>

        <DialogDescription>
          确定要删除选中的 {count} 个资产吗？此操作不会删除源文件。
        </DialogDescription>

        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={loading}>
            取消
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={loading}>
            {loading ? '删除中...' : `确认删除`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
