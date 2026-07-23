// DiagnosticRightPanel — 诊断问题详情面板 (w-96)
// Phase C4: 头部 + 属性表 + ErrorLog + 操作按钮
// ponytail: 纯 Props 组件，通过父组件注入数据 | 触发条件: 诊断子系统 Phase C | 添加日期: 2026-07-23

import { X, Maximize2, FileText } from 'lucide-react';
import type { DiagnosticIssue } from '@/types/diagnostic';
import type { SourceHealthMap } from '@shared/types/sourceHealth';

export interface DiagnosticRightPanelProps {
  issue: DiagnosticIssue | null;
  connectivity: SourceHealthMap | null;
  isLoading?: boolean;
  onClose?: () => void;
  onRetry?: (source: string) => void;
  onDismiss?: (id: string) => void;
  onEditConfig?: () => void;
}

const SEVERITY_CONFIG: Record<string, { label: string; color: string; borderColor: string }> = {
  error: { label: '严重', color: 'bg-destructive', borderColor: 'border-destructive text-destructive' },
  warning: { label: '警告', color: 'bg-[#F59E0B]', borderColor: 'border-[#F59E0B]/50 text-[#F59E0B]' },
  info: { label: '信息', color: 'bg-[#3B82F6]', borderColor: 'border-[#3B82F6]/50 text-[#3B82F6]' },
};

export function DiagnosticRightPanel({
  issue,
  connectivity,
  isLoading = false,
  onClose,
  onRetry,
  onDismiss,
  onEditConfig,
}: DiagnosticRightPanelProps) {
  // Loading
  if (isLoading) {
    return (
      <aside className="w-96 shrink-0 flex flex-col min-h-0 bg-card border-l border-border">
        {/* Header skeleton */}
        <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border-subtle">
          <div className="h-4 w-32 bg-muted animate-pulse rounded" />
        </div>
        {/* Properties skeleton */}
        <div className="flex-1 overflow-y-auto min-h-0 p-4 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-1">
              <div className="h-3 w-16 bg-muted animate-pulse rounded" />
              <div className="h-4 w-full bg-muted animate-pulse rounded" />
            </div>
          ))}
          {/* ErrorLog skeleton */}
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={`log-${i}`} className="h-4 w-full bg-muted animate-pulse rounded" />
          ))}
        </div>
      </aside>
    );
  }

  // Empty state
  if (!issue) {
    return (
      <aside className="w-96 shrink-0 flex flex-col min-h-0 bg-card border-l border-border">
        <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border-subtle">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            诊断
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-0.5 rounded transition-colors hover:bg-hover text-muted-foreground"
              aria-label="关闭"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-2 p-4">
          <FileText className="w-12 h-12 text-muted-foreground/40" />
          <p className="text-xs text-muted-foreground">暂无诊断问题</p>
        </div>
      </aside>
    );
  }

  const severity = SEVERITY_CONFIG[issue.level] ?? SEVERITY_CONFIG.info;
  const isHttpSource = issue.source === 'api';
  const isDismissable = !issue.resolved;

  return (
    <aside className="w-96 shrink-0 flex flex-col min-h-0 bg-card border-l border-border">
      {/* Header: 标题 + 关闭/最大化 */}
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border-subtle">
        <h4 className="text-sm font-semibold truncate">{issue.description}</h4>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="p-0.5 rounded transition-colors hover:bg-hover text-muted-foreground"
            aria-label="最大化"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-0.5 rounded transition-colors hover:bg-hover text-muted-foreground"
              aria-label="关闭"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto min-h-0 p-4 space-y-4">
        {/* 属性表 */}
        <dl className="space-y-2">
          {/* 严重程度 */}
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">严重程度</dt>
            <dd className="text-xs text-foreground mt-0.5 flex items-center gap-1.5">
              <span
                className={`inline-block px-1.5 py-0.5 rounded text-[10px] border ${severity.borderColor}`}
              >
                <span className={`inline-block w-1.5 h-1.5 rounded-full mr-1 ${severity.color}`} />
                {severity.label}
              </span>
            </dd>
          </div>

          {/* 类型 */}
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">类型</dt>
            <dd className="text-xs text-foreground mt-0.5">{issue.source}</dd>
          </div>

          {/* 时间戳 */}
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">时间戳</dt>
            <dd className="text-xs font-mono text-foreground mt-0.5">{issue.timestamp}</dd>
          </div>

          {/* 源 */}
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">源</dt>
            <dd className="text-xs text-foreground mt-0.5">{issue.source}</dd>
          </div>

          {/* HTTP 状态码（仅 API 源） */}
          {isHttpSource && issue.code !== undefined && (
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">HTTP 状态码</dt>
              <dd className="text-xs font-mono text-foreground mt-0.5">{issue.code}</dd>
            </div>
          )}
        </dl>

        {/* ErrorLog: 堆栈信息 */}
        {issue.stack && (
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">错误日志</dt>
            <pre className="text-[11px] font-mono rounded-md p-2.5 bg-muted text-destructive whitespace-pre-wrap break-all max-h-[200px] overflow-y-auto">
              {issue.stack}
            </pre>
          </div>
        )}

        {/* 操作按钮 */}
        {isDismissable && (
          <div className="flex gap-2 pt-2 border-t border-border-subtle">
            {onRetry && (
              <button
                type="button"
                data-testid="diagnostic-retry-btn"
                onClick={() => onRetry(issue.source)}
                className="flex-1 h-8 rounded-md border border-primary text-primary text-xs hover:bg-primary/10 transition-colors"
              >
                重试连接
              </button>
            )}
            {onEditConfig && (
              <button
                type="button"
                data-testid="diagnostic-edit-config-btn"
                onClick={onEditConfig}
                className="flex-1 h-8 rounded-md border border-border text-foreground text-xs hover:bg-accent transition-colors"
              >
                编辑配置
              </button>
            )}
            {onDismiss && (
              <button
                type="button"
                data-testid="diagnostic-dismiss-btn"
                onClick={() => onDismiss(issue.id)}
                className="flex-1 h-8 rounded-md border border-border text-muted-foreground text-xs hover:bg-accent transition-colors"
              >
                忽略
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

export default DiagnosticRightPanel;
