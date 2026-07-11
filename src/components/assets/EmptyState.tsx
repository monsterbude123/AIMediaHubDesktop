// src/components/assets/EmptyState.tsx
// 空状态 — FolderOpen 图标 + 提示文字

import { FolderOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface EmptyStateProps {
  message?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  message = '还没有资产',
  description = '请先添加存储目录并开始扫描',
  actionLabel = '添加资产目录',
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-4">
      <FolderOpen className="w-16 h-16 text-muted-foreground" />
      <p className="text-lg font-medium text-foreground/70">{message}</p>
      <p className="text-sm text-muted-foreground max-w-sm text-center">{description}</p>
      {onAction && (
        <Button variant="outline" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
