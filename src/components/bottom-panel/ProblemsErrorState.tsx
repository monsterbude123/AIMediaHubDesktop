// src/components/bottom-panel/ProblemsErrorState.tsx
// 15-bottom-panel-problems: 错误状态
// Authority: spec §AC-10 + design §2.7 D7 方案 A

import { AlertCircle, RefreshCw } from 'lucide-react';

interface ProblemsErrorStateProps {
  error: Error | null;
  onRetry: () => void;
}

export default function ProblemsErrorState({ error, onRetry }: ProblemsErrorStateProps) {
  return (
    <div
      data-testid="problems-error-state"
      className="flex flex-col items-center justify-center h-full w-full text-xs text-muted-foreground px-4"
    >
      <AlertCircle className="w-5 h-5 text-destructive mb-2" />
      <p className="font-medium text-foreground">⚠️ 加载问题失败</p>
      <p className="text-muted-foreground/70 mt-0.5 max-w-md text-center break-all">
        {error?.message ?? '未知错误'}
      </p>
      <button
        type="button"
        onClick={onRetry}
        data-testid="problems-retry-button"
        className="mt-3 flex items-center gap-1 h-6 px-3 text-xs text-muted-foreground hover:text-foreground transition-colors border border-border rounded"
      >
        <RefreshCw className="w-3 h-3" />
        重试
      </button>
    </div>
  );
}
