// src/components/assets/EmptyState.tsx
// 空状态 — FolderOpen 图标 + 提示文字

import { FileSearch } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface EmptyStateProps {
  message?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  message = '选择一个文件开始浏览',
  description = '请先在侧边栏选择文件夹或目录',
  actionLabel = '添加资产目录',
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-4">
      <FileSearch className="w-7 h-7 text-muted-foreground" />
      <p className="text-sm font-medium text-foreground/70">{message}</p>
      <p className="text-xs text-muted-foreground max-w-sm text-center">{description}</p>
      {onAction && (
        <Button variant="outline" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
