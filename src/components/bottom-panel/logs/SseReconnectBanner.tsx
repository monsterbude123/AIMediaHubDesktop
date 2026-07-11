// src/components/bottom-panel/logs/SseReconnectBanner.tsx
// 12-bottom-panel-logs: SSE 断线/重连横幅
// 4 状态: connecting / reconnecting / offline / connected (无横幅)

import { AlertCircle, Loader2, WifiOff } from 'lucide-react';
import type { LogStreamStatus } from './types';

interface SseReconnectBannerProps {
  status: LogStreamStatus;
  reconnectAttempt?: number;
  onReconnect?: () => void;
}

export default function SseReconnectBanner({
  status,
  reconnectAttempt = 0,
  onReconnect,
}: SseReconnectBannerProps) {
  if (status === 'open' || status === 'closed') {
    return null;
  }

  if (status === 'connecting') {
    return (
      <div
        data-testid="sse-banner-connecting"
        className="flex items-center gap-2 px-3 py-1.5 bg-blue-500/10 border-b border-blue-500/30 text-xs text-blue-400"
      >
        <Loader2 className="w-3 h-3 animate-spin" />
        正在连接日志服务...
      </div>
    );
  }

  if (status === 'reconnecting') {
    return (
      <div
        data-testid="sse-banner-reconnecting"
        className="flex items-center gap-2 px-3 py-1.5 bg-yellow-500/10 border-b border-yellow-500/30 text-xs text-yellow-400"
      >
        <Loader2 className="w-3 h-3 animate-spin" />
        连接断开，正在重连... (第 {reconnectAttempt} 次)
      </div>
    );
  }

  if (status === 'offline') {
    return (
      <div
        data-testid="sse-banner-offline"
        className="flex items-center justify-between gap-2 px-3 py-1.5 bg-red-500/10 border-b border-red-500/30 text-xs text-red-400"
      >
        <div className="flex items-center gap-2">
          <WifiOff className="w-3 h-3" />
          日志服务连接失败（已重试 {reconnectAttempt} 次）
        </div>
        {onReconnect && (
          <button
            onClick={onReconnect}
            type="button"
            className="flex items-center gap-1 px-2 py-0.5 hover:bg-red-500/20 rounded transition-colors"
          >
            <AlertCircle className="w-3 h-3" />
            重试
          </button>
        )}
      </div>
    );
  }

  return null;
}
