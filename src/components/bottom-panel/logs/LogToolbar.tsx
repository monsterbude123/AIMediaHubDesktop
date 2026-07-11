// src/components/bottom-panel/logs/LogToolbar.tsx
// 12-bottom-panel-logs: 工具栏（计数 + 清空 + 导出 JSON/Text）

import { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { logsApi } from '@/shared/api-client';

interface LogToolbarProps {
  bufferSize: number;
  bufferCapacity: number;
  status: string;
  onClear: () => void | Promise<void>;
  onExport?: (format: 'json' | 'text') => void;
}

export default function LogToolbar({
  bufferSize,
  bufferCapacity,
  status,
  onClear,
  onExport,
}: LogToolbarProps) {
  const [exporting, setExporting] = useState(false);

  // 深度防御（Round 3, 2026-07-10）：上游任意环节传 undefined 时不崩。
  // 触发根因：用户最新诊断包报 TypeError: Cannot read properties of undefined
  // (reading 'toLocaleString') at LogToolbar.tsx:95/97。
  // 即便 LogsView / useLogStream 已做兜底，作为消费方仍做最终防御，
  // 防止任何未来调用方（如直接复用 LogToolbar 的页面）传 undefined 进来。
  const safeBufferSize = bufferSize ?? 0;
  const safeBufferCapacity = bufferCapacity ?? 0;

  const handleExport = async (format: 'json' | 'text') => {
    if (onExport) {
      onExport(format);
      return;
    }
    setExporting(true);
    try {
      const res = await logsApi.export(format);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      // 解析 Content-Disposition 获取文件名
      const disposition = res.headers.get('content-disposition') ?? '';
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? `logs.${format}`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`导出 ${format.toUpperCase()} 成功`);
    } catch (err) {
      toast.error(`导出失败: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExporting(false);
    }
  };

  const handleClear = async () => {
    if (!confirm('确认清空全部日志？此操作不可撤销。')) return;
    try {
      await onClear();
      toast.success('日志已清空');
    } catch (err) {
      toast.error(`清空失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const statusLabel =
    status === 'open'
      ? '已连接'
      : status === 'connecting'
        ? '连接中'
        : status === 'reconnecting'
          ? '重连中'
          : status === 'offline'
            ? '离线'
            : status === 'closed'
              ? '已关闭'
              : status;

  const statusColor =
    status === 'open'
      ? 'text-green-400'
      : status === 'reconnecting' || status === 'connecting'
        ? 'text-yellow-400'
        : status === 'offline' || status === 'closed'
          ? 'text-red-400'
          : 'text-muted-foreground';

  return (
    <div
      data-testid="log-toolbar"
      className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-card/30 text-xs shrink-0"
    >
      <div className="flex items-center gap-3 text-muted-foreground">
        <span data-testid="log-buffer-size">
          <span className="font-mono">{safeBufferSize.toLocaleString()}</span>
          {' / '}
          <span className="font-mono">{safeBufferCapacity.toLocaleString()}</span>
          {' 条'}
        </span>
        <span data-testid="log-status" className={statusColor}>
          ● {statusLabel}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <button
          data-testid="log-export-json"
          onClick={() => handleExport('json')}
          disabled={exporting}
          type="button"
          className="flex items-center gap-1 h-6 px-2 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
        >
          <Download className="w-3 h-3" />
          JSON
        </button>
        <button
          data-testid="log-export-text"
          onClick={() => handleExport('text')}
          disabled={exporting}
          type="button"
          className="flex items-center gap-1 h-6 px-2 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
        >
          <Download className="w-3 h-3" />
          Text
        </button>
        <button
          data-testid="log-clear-button"
          onClick={handleClear}
          type="button"
          className="flex items-center gap-1 h-6 px-2 text-xs text-muted-foreground hover:text-destructive transition-colors"
        >
          <Trash2 className="w-3 h-3" />
          清空
        </button>
      </div>
    </div>
  );
}
