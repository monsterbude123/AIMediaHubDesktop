// src/modules/assets/components/DedupeResultDialog.tsx
// 25-asset-deduplication T16: 执行结果 Dialog
//
// 状态机: success / partial / error / conflict
// 触发入口: DedupeConfirmDialog「执行删除」后
//
// 对齐原型: docs/specs/changes/25-asset-deduplication/prototypes/dedupe-result-dialog.md
// 对齐契约: validation-rules.md §3 互斥 / §1.1-BR-1, §2 事务 / §1.8-BR-8
//
// 关键约束:
//   - 4 状态机分别对应不同视觉（绿/黄/红/橙）
//   - 409 冲突 → 倒计时自动重试（取消可中止）
//   - 失败 → 「重试」按钮（重新打开 confirm-dialog）
//   - 成功 → 「查看列表」按钮关闭并触发列表刷新

import { useState, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Ban,
  RotateCw,
  X,
} from 'lucide-react';
import type { DedupeResponse } from '@/shared/types/asset';
import { cn } from '@/lib/utils';

// ── 类型 ──

export interface DedupeResultDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 来自 executeDedupe 的响应；undefined 表示进入的是错误/冲突态 */
  response: DedupeResponse | null;
  /** 错误场景：error code + message（来自 catch 块） */
  error?: { code: number; message: string } | null;
  onRetry: () => void;
  onViewList: () => void;
}

const AUTO_RETRY_SECONDS = 12;

// ponytail: bytes 转换复用 | 触发条件: 国际化需要时升级 | 添加日期: 2026-07-19
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const v = bytes / Math.pow(1024, i);
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

// ── 组件 ──

export function DedupeResultDialog({
  open,
  onOpenChange,
  response,
  error,
  onRetry,
  onViewList,
}: DedupeResultDialogProps) {
  // 倒计时状态 (仅 conflict 用)
  const [retryCountdown, setRetryCountdown] = useState(AUTO_RETRY_SECONDS);
  const [autoRetryEnabled, setAutoRetryEnabled] = useState(true);

  // 倒计时副作用
  useEffect(() => {
    if (!open || !error) return;
    if (!autoRetryEnabled) return;
    if (retryCountdown <= 0) {
      onRetry();
      return;
    }
    const timer = setTimeout(() => setRetryCountdown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [open, error, retryCountdown, autoRetryEnabled, onRetry]);

  // 打开/关闭时重置
  useEffect(() => {
    if (open) {
      setRetryCountdown(AUTO_RETRY_SECONDS);
      setAutoRetryEnabled(true);
    }
  }, [open]);

  const handleClose = useCallback(() => {
    onOpenChange(false);
  }, [onOpenChange]);

  // ── 状态判定 ──
  // success: 有 response 且 failed.length = 0
  // partial: 有 response 且 failed.length > 0
  // conflict: error.code = 102001 (validation-rules §3.4)
  // error: 其他错误
  const isConflict = error?.code === 102001;
  const isError = !!error && !isConflict;
  const isSuccess = !error && response && response.failed.length === 0;
  const isPartial = !error && response && response.failed.length > 0;

  // ── 渲染 ──
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-testid="dedupe-result-dialog">
        {isSuccess && response && (
          <>
            <DialogHeader>
              <div className="flex flex-col items-center gap-2 py-2">
                <div className="p-3 rounded-full bg-green-500/10">
                  <CheckCircle2 className="w-10 h-10 text-green-500" />
                </div>
                <DialogTitle>去重完成</DialogTitle>
                <DialogDescription>去重执行成功</DialogDescription>
              </div>
            </DialogHeader>

            <div className="mx-6 p-3 rounded bg-muted/20 text-xs space-y-1">
              <Stat label="成功删除" value={`${response.deleted_ids.length} 项`} />
              <Stat label="释放空间" value={formatBytes(response.freed_bytes)} />
              <Stat
                label="跳过"
                value={`${response.skipped.length} 组（跨挂载点重复）`}
              />
              <Stat label="失败" value={`${response.failed.length} 项`} />
              <Stat
                label="缩略图清理"
                value={`${response.deleted_ids.length - response.thumbnail_cleanup_warnings}/${response.deleted_ids.length} 成功，${response.thumbnail_cleanup_warnings} 警告`}
              />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => { handleClose(); onViewList(); }}>
                查看列表
              </Button>
              <Button onClick={handleClose}>关闭</Button>
            </DialogFooter>
          </>
        )}

        {isPartial && response && (
          <>
            <DialogHeader>
              <div className="flex flex-col items-center gap-2 py-2">
                <div className="p-3 rounded-full bg-yellow-500/10">
                  <AlertTriangle className="w-10 h-10 text-yellow-500" />
                </div>
                <DialogTitle>去重完成</DialogTitle>
                <DialogDescription>
                  去重部分完成（{response.deleted_ids.length}/{response.deleted_ids.length + response.failed.length} 成功）
                </DialogDescription>
              </div>
            </DialogHeader>

            <div className="mx-6 p-3 rounded bg-muted/20 text-xs space-y-1">
              <Stat label="成功删除" value={`${response.deleted_ids.length} 项`} />
              <Stat label="失败" value={`${response.failed.length} 项`} />
              <Stat label="跳过" value={`${response.skipped.length} 组（跨挂载点）`} />
              <Stat label="释放空间" value={formatBytes(response.freed_bytes)} />
            </div>

            {response.failed.length > 0 && (
              <div className="mx-6 max-h-32 overflow-y-auto p-3 rounded border border-yellow-500/30 bg-yellow-500/5 text-xs">
                <div className="font-medium mb-1 text-yellow-600">失败明细:</div>
                {response.failed.map((f) => (
                  <div key={f.id} className="font-mono text-muted-foreground">
                    id={f.id} · {f.reason}
                  </div>
                ))}
              </div>
            )}

            <DialogFooter>
              {response.failed.length > 0 && (
                <Button variant="outline" onClick={onRetry}>
                  重试失败项
                </Button>
              )}
              <Button onClick={handleClose}>关闭</Button>
            </DialogFooter>
          </>
        )}

        {isError && error && (
          <>
            <DialogHeader>
              <div className="flex flex-col items-center gap-2 py-2">
                <div className="p-3 rounded-full bg-red-500/10">
                  <XCircle className="w-10 h-10 text-red-500" />
                </div>
                <DialogTitle>去重失败</DialogTitle>
                <DialogDescription>去重执行失败，事务已回滚</DialogDescription>
              </div>
            </DialogHeader>

            <div className="mx-6 p-3 rounded bg-muted/20 text-xs space-y-1">
              <Stat label="错误码" value={String(error.code)} />
              <Stat label="原因" value={error.message} className="text-destructive" />
              <Stat label="数据库" value="全部资产保持不变（已 ROLLBACK）" />
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={handleClose}>关闭</Button>
              <Button onClick={onRetry}>重试</Button>
            </DialogFooter>
          </>
        )}

        {isConflict && error && (
          <>
            <DialogHeader>
              <div className="flex flex-col items-center gap-2 py-2">
                <div className="p-3 rounded-full bg-orange-500/10">
                  <Ban className="w-10 h-10 text-orange-500" />
                </div>
                <DialogTitle>去重失败</DialogTitle>
                <DialogDescription>与扫描任务冲突，请等待扫描完成</DialogDescription>
              </div>
            </DialogHeader>

            <div className="mx-6 p-3 rounded bg-muted/20 text-xs space-y-1">
              <Stat label="错误码" value={String(error.code)} />
              <Stat label="原因" value={error.message} />
              <Stat label="建议" value="等待扫描完成（约 X 秒）后重试" />
              <Stat label="提示" value="可在右下角进度条查看扫描状态" />
            </div>

            <div className="mx-6 text-xs flex items-center justify-between px-1">
              <span className="text-muted-foreground">
                {autoRetryEnabled
                  ? `倒计时: ${retryCountdown}s 后自动重试...`
                  : '自动重试已取消'}
              </span>
              <button
                onClick={() => setAutoRetryEnabled(false)}
                className="text-muted-foreground hover:text-foreground underline"
                data-testid="dedupe-result-cancel-auto-retry"
              >
                {autoRetryEnabled ? '取消自动重试' : '已取消'}
              </button>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={handleClose}>关闭</Button>
              <Button
                onClick={onRetry}
                disabled={autoRetryEnabled && retryCountdown > 0}
                data-testid="dedupe-result-retry"
              >
                {autoRetryEnabled && retryCountdown > 0
                  ? `立即重试 (${retryCountdown})`
                  : '立即重试'}
              </Button>
            </DialogFooter>
          </>
        )}

        {/* Fallback: response is null 且无 error（不应出现，仅防御） */}
        {!isSuccess && !isPartial && !isError && !isConflict && (
          <DialogHeader>
            <DialogTitle>未知状态</DialogTitle>
            <RotateCw className="w-4 h-4 animate-spin" />
          </DialogHeader>
        )}

        {/* 关闭按钮（无障碍） */}
        <button
          onClick={handleClose}
          className="absolute right-4 top-4 rounded-sm opacity-70 hover:opacity-100"
          aria-label="关闭"
        >
          <X className="w-4 h-4" />
        </button>
      </DialogContent>
    </Dialog>
  );
}

// ── 子组件 ──

function Stat({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn('font-medium', className)}>{value}</span>
    </div>
  );
}
