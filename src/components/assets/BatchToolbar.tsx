// src/components/assets/BatchToolbar.tsx
// 批量操作工具栏 — 多选模式时替代 AssetToolbar

import { X, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface BatchToolbarProps {
  selectedCount: number;
  onDelete: () => void;
  onCancel: () => void;
  className?: string;
}

export function BatchToolbar({
  selectedCount,
  onDelete,
  onCancel,
  className,
}: BatchToolbarProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 px-3 py-2 bg-green-500/10 border border-green-500/30 rounded-lg',
        className,
      )}
    >
      <span className="text-sm text-green-400 font-medium">已选 {selectedCount} 项</span>

      <div className="flex-1" />

      <Button
        variant="destructive"
        size="sm"
        disabled={selectedCount === 0}
        onClick={onDelete}
      >
        <Trash2 className="w-4 h-4 mr-1" />
        删除
      </Button>

      <Button variant="ghost" size="sm" onClick={onCancel}>
        <X className="w-4 h-4 mr-1" />
        取消
      </Button>
    </div>
  );
}
