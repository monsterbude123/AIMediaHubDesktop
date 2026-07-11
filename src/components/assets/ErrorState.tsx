// src/components/assets/ErrorState.tsx
// 错误状态 — AlertTriangle 图标 + 重试按钮

import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useState } from 'react';

interface ErrorStateProps {
  message?: string;
  description?: string;
  errorDetail?: string;
  onRetry?: () => void;
}

export function ErrorState({
  message = '加载失败',
  description = '无法连接到服务器，请检查后端是否已启动',
  errorDetail,
  onRetry,
}: ErrorStateProps) {
  const [showDetail, setShowDetail] = useState(false);

  return (
    <div className="flex flex-col items-center justify-center py-20 gap-4">
      <AlertTriangle className="w-16 h-16 text-amber-500" />
      <p className="text-lg font-medium text-slate-300">{message}</p>
      <p className="text-sm text-slate-500 max-w-sm text-center">{description}</p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          重试
        </Button>
      )}
      {errorDetail && (
        <div className="w-full max-w-md">
          <button
            onClick={() => setShowDetail(!showDetail)}
            className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 mx-auto"
          >
            {showDetail ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            错误详情
          </button>
          {showDetail && (
            <pre className="mt-2 p-3 bg-slate-900 rounded text-xs text-slate-400 overflow-x-auto max-h-40">
              {errorDetail}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
