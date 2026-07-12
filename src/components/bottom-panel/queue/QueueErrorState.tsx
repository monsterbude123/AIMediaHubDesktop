// src/components/bottom-panel/queue/QueueErrorState.tsx
// 16-bottom-panel-queue: 错误状态
// Authority: spec §S1 + prototypes/queue-view.md 图 E
// 风格与 15-problems ErrorState 一致

import { AlertCircle, RefreshCw } from 'lucide-react';

interface QueueErrorStateProps {
  error: string | null;
  onRetry: () => void;
}

export default function QueueErrorState({ error, onRetry }: QueueErrorStateProps) {
  return (
    <div
      data-testid="queue-error-state"
      className="flex flex-col items-center justify-center h-full w-full text-xs text-muted-foreground px-4"
    >
      <AlertCircle className="w-5 h-5 text-destructive mb-2" />
      <p className="font-medium text-foreground">⚠️ 加载任务队列失败</p>
      <p className="text-muted-foreground/70 mt-0.5 max-w-md text-center break-all">
        {error ?? '未知错误'}
      </p>
      <button
        type="button"
        onClick={onRetry}
        data-testid="queue-retry-button"
        className="mt-3 flex items-center gap-1 h-6 px-3 text-xs text-muted-foreground hover:text-foreground transition-colors border border-border rounded"
      >
        <RefreshCw className="w-3 h-3" />
        重试
      </button>
    </div>
  );
}
