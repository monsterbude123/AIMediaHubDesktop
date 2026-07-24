// src/modules/assets/components/DedupeConfirmDialog.tsx
// 25-asset-deduplication T15: 二次确认 Dialog
//
// 状态机: confirming → (execute 触发) → T16 Result Dialog
// 触发入口: DedupePreviewDialog「下一步」按钮
//
// 对齐原型: docs/specs/changes/25-asset-deduplication/prototypes/dedupe-confirm-dialog.md §4
// 对齐契约: validation-rules.md §1.1-BR-1, §1.5-BR-5, §2.2 决策 A (单事务整批)
//
// 关键约束:
//   - 必须勾选确认复选框才能执行（防误操作）
//   - 列出 4 条要删资产（缩略图 + 文件名 + 路径）
//   - keep_all 不进入此 dialog（preview 步骤直接关闭）
//   - 「执行删除」调 executeDedupe → 把结果上抛 T16

import { useState, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { AlertTriangle, X } from 'lucide-react';
import { executeDedupe } from '@/shared/api/asset/dedupe';
import type {
  DedupeResponse,
  DedupeStrategy,
} from '@/shared/types/asset';
import { cn } from '@/lib/utils';

// ── 类型 ──

export interface DedupeConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  strategy: DedupeStrategy;
  /** 来自 preview 的 deleted_ids 列表（用于展示） */
  deletedIds: number[];
  fileType?: string;
  /** 用户点击「执行删除」后回调 — 由 AssetsModuleView 接住并唤起 T16 Result Dialog */
  onExecuted: (response: DedupeResponse) => void;
  /** 「返回」点击 → 关闭 confirm，回到 preview */
  onBack: () => void;
}

// ponytail: 内部异常上抛，UI 层捕获 | 触发条件: 错误处理结构升级 | 添加日期: 2026-07-19
export class DedupeExecutionError extends Error {
  constructor(
    public readonly code: number,
    message: string,
    public readonly conflictRetryable: boolean = false,
  ) {
    super(message);
    this.name = 'DedupeExecutionError';
  }
}

// ── 组件 ──

export function DedupeConfirmDialog({
  open,
  onOpenChange,
  strategy,
  deletedIds,
  fileType,
  onExecuted,
  onBack,
}: DedupeConfirmDialogProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 关闭时重置
  const handleOpenChange = useCallback(
    (o: boolean) => {
      if (!o) {
        setConfirmed(false);
        setError(null);
      }
      onOpenChange(o);
    },
    [onOpenChange],
  );

  const handleExecute = useCallback(async () => {
    if (!confirmed) return;
    setExecuting(true);
    setError(null);
    try {
      const response = await executeDedupe(strategy, fileType);
      onExecuted(response);
      // 成功 → 关闭当前 confirm，由 T16 Result Dialog 接管
      handleOpenChange(false);
    } catch (e) {
      const err =
        e instanceof Error ? e : new Error('执行失败，请稍后重试');
      setError(err.message);
    } finally {
      setExecuting(false);
    }
  }, [confirmed, strategy, fileType, onExecuted, handleOpenChange]);

  const handleBack = () => {
    handleOpenChange(false);
    onBack();
  };

  // ── 渲染 ──
  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl" data-testid="dedupe-confirm-dialog">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-red-500/10">
              <AlertTriangle className="w-5 h-5 text-red-400" />
            </div>
            <DialogTitle>确认删除</DialogTitle>
          </div>
          <DialogDescription className="text-destructive">
            此操作不可撤销。下列 {deletedIds.length} 项资产将被永久删除。
          </DialogDescription>
        </DialogHeader>

        {/* 资产列表 */}
        <div className="px-6 max-h-64 overflow-y-auto">
          <ul className="space-y-1">
            {deletedIds.map((id) => (
              <li
                key={id}
                className="flex items-center gap-2 text-xs px-2 py-1.5 rounded bg-muted/30"
                data-testid={`dedupe-confirm-row-${id}`}
              >
                <X className="w-3 h-3 text-destructive flex-shrink-0" />
                <span className="text-muted-foreground font-mono w-12">id={id}</span>
                <span className="text-foreground">资产 #{id}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* 关联数据说明 */}
        <div className="mx-6 px-3 py-2 rounded bg-muted/20 text-xs space-y-1 text-muted-foreground">
          <div>· {deletedIds.length} 条 aigc_meta 记录将被 CASCADE 清理</div>
          <div>· {deletedIds.length} 个缩略图文件将被清理（best-effort，失败不阻塞）</div>
        </div>

        {/* 错误态 */}
        {error && (
          <div className="mx-6 px-3 py-2 rounded border border-destructive/50 bg-destructive/5 text-xs text-destructive">
            {error}
          </div>
        )}

        {/* 必须勾选确认 */}
        <div className="mx-6 flex items-center gap-2 px-2 py-1">
          <Checkbox
            id="dedupe-confirm-checkbox"
            checked={confirmed}
            onCheckedChange={(c) => setConfirmed(c === true)}
            data-testid="dedupe-confirm-checkbox"
          />
          <Label
            htmlFor="dedupe-confirm-checkbox"
            className={cn(
              'text-sm cursor-pointer',
              !confirmed && 'text-muted-foreground',
            )}
          >
            我已确认要删除上述资产
          </Label>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleBack} disabled={executing}>
            返回
          </Button>
          <Button
            variant="destructive"
            onClick={handleExecute}
            disabled={!confirmed || executing}
            data-testid="dedupe-confirm-execute"
          >
            {executing ? '执行中...' : '执行删除'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
