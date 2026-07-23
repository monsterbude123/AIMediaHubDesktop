// EmptyState — 无数据空状态
// 原型: ui-ux-logic.md §2.2 EmptyState

import { TriangleAlert } from 'lucide-react';

export interface EmptyStateProps {
  onRetry: () => void;
}

export function EmptyState({ onRetry }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-8 min-h-[400px]">
      <TriangleAlert
        className="w-12 h-12 mb-4 text-muted-foreground"
        aria-hidden="true"
      />
      <h2 className="text-lg font-medium text-foreground mb-2">暂无可用模块</h2>
      <p className="text-sm text-muted-foreground mb-6 text-center max-w-sm">
        模块注册表为空或加载失败，请检查服务连接后重新加载。
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="px-4 py-2 rounded-md border border-border text-sm text-foreground hover:bg-accent transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        重新加载
      </button>
    </div>
  );
}
