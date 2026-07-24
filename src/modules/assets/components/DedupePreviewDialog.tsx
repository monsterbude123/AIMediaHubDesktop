// src/modules/assets/components/DedupePreviewDialog.tsx
// 25-asset-deduplication T14: 批量去重 Preview Dialog
//
// 状态机：preview / strategy-selected / keep-all / confirming
// 触发入口: AssetsModuleView「批量去重」按钮 / Sidebar「去重」按钮
//
// 对齐原型: docs/specs/changes/25-asset-deduplication/prototypes/dedupe-confirm-dialog.md §1-3
// 对齐契约: docs/contracts/changes/25-asset-deduplication/api-contracts.md §3
//            docs/contracts/changes/25-asset-deduplication/domain-models.md §1
//            docs/contracts/changes/25-asset-deduplication/validation-rules.md §1.5/1.6/1.9
//
// 关键契约对齐:
//   - 切换 strategy → 重新调 POST /dedupe {preview: true}（BR-9: preview 不持锁不改 DB）
//   - 跨挂载点组全跳过 (validation-rules §4 ADR-5)
//   - keep_all 是 no-op（validation-rules §1.8 BR-8）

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
import { CheckCircle2, XCircle, Ban, Info, AlertCircle, Circle, CheckCircle } from 'lucide-react';
import { previewDedupe } from '@/shared/api/asset/dedupe';
import type {
  DedupeResponse,
  DedupeStrategy,
  DedupeSkipped,
} from '@/shared/types/asset';
import { cn } from '@/lib/utils';

// ── 类型 ──

export interface DedupePreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 当前 filter 的 file_type (CSV)，传给 preview */
  fileType?: string;
  /** 「下一步」点击 → 唤起 DedupeConfirmDialog */
  onNext: (strategy: DedupeStrategy, previewData: DedupeResponse) => void;
}

const STRATEGY_OPTIONS: Array<{
  value: DedupeStrategy;
  label: string;
  description: string;
}> = [
  {
    value: 'keep_newest',
    label: '保留最新',
    description: '删除每组 modified_time 较早的副本',
  },
  {
    value: 'keep_oldest',
    label: '保留最早',
    description: '删除每组 modified_time 较晚的副本',
  },
  {
    value: 'keep_all',
    label: '不操作',
    description: '仅查看，不修改任何资产',
  },
];

// ponytail: bytes 转换不引入新依赖 | 触发条件: 国际化需要时升级 | 添加日期: 2026-07-19
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const v = bytes / Math.pow(1024, i);
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

// ── 组件 ──

export function DedupePreviewDialog({
  open,
  onOpenChange,
  fileType,
  onNext,
}: DedupePreviewDialogProps) {
  const [strategy, setStrategy] = useState<DedupeStrategy>('keep_newest');
  const [preview, setPreview] = useState<DedupeResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 切换 strategy → 实时调 preview API
  const runPreview = useCallback(
    async (s: DedupeStrategy) => {
      // keep_all: 不调 API（无操作可预览）— 留 preview 为空
      if (s === 'keep_all') {
        setPreview(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const data = await previewDedupe(s, fileType);
        setPreview(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : '预览失败');
        setPreview(null);
      } finally {
        setLoading(false);
      }
    },
    [fileType],
  );

  // 初始 / 打开时跑一次 preview
  useEffect(() => {
    if (open) {
      runPreview(strategy);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, strategy]);

  const handleStrategyChange = (v: DedupeStrategy) => {
    setStrategy(v);
  };

  const handleNext = () => {
    onNext(strategy, preview ?? EMPTY_PREVIEW);
  };

  // ── 渲染 ──
  const deletedCount = preview?.deleted_ids.length ?? 0;
  const skippedCount = preview?.skipped.length ?? 0;
  const freedBytes = preview?.freed_bytes ?? 0;
  const isKeepAll = strategy === 'keep_all';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col" data-testid="dedupe-preview-dialog">
        <DialogHeader>
          <DialogTitle>批量去重</DialogTitle>
          <DialogDescription>
            选择保留策略，预览将被删除的资产。预览不会修改任何数据。
          </DialogDescription>
        </DialogHeader>

        {/* 策略选择 */}
        <div className="space-y-2 px-6">
          <h4 className="text-sm font-medium">策略选择</h4>
          <div className="space-y-1" data-testid="dedupe-strategy-radio">
            {STRATEGY_OPTIONS.map((opt) => {
              const selected = strategy === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleStrategyChange(opt.value)}
                  className={cn(
                    'w-full flex items-center gap-2 p-2 rounded text-left transition-colors',
                    selected
                      ? 'bg-primary/10 border border-primary/30'
                      : 'hover:bg-accent border border-transparent',
                  )}
                  data-testid={`strategy-option-${opt.value}`}
                >
                  {selected ? (
                    <CheckCircle className="w-4 h-4 text-primary flex-shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                  )}
                  <div className="flex-1">
                    <div className="text-sm font-medium">{opt.label}</div>
                    <div className="text-xs text-muted-foreground">{opt.description}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* keep_all 提示 */}
        {isKeepAll && (
          <div className="mx-6 flex items-start gap-2 p-3 rounded bg-blue-500/10 text-sm">
            <Info className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
            <div>
              已选择「不操作」：点击「确认（关闭）」将直接关闭对话框，无副作用。
            </div>
          </div>
        )}

        {/* 错误态 */}
        {error && !isKeepAll && (
          <div className="mx-6 flex items-start gap-2 p-3 rounded border border-destructive/50 bg-destructive/5 text-sm text-destructive">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <div>无法获取预览数据。</div>
              <div className="text-xs opacity-70 mt-1">{error}</div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => runPreview(strategy)}
              disabled={loading}
            >
              重试
            </Button>
          </div>
        )}

        {/* 预览明细（滚动区） */}
        {!isKeepAll && !error && preview && (
          <div className="flex-1 overflow-y-auto px-6 min-h-0">
            <h4 className="text-sm font-medium mb-2">
              预览（{strategy}）
              {preview.note && (
                <span className="ml-2 text-xs text-muted-foreground italic">
                  {preview.note}
                </span>
              )}
            </h4>

            {/* 删除明细 */}
            <div className="space-y-1 mb-4">
              {preview.deleted_ids.length === 0 && preview.kept_ids.length === 0 && (
                <div className="text-xs text-muted-foreground italic p-2">
                  无可预览项
                </div>
              )}
              {preview.deleted_ids.map((id) => (
                <PreviewRow key={`d-${id}`} type="delete" id={id} />
              ))}
              {preview.kept_ids.map((id) => (
                <PreviewRow key={`k-${id}`} type="keep" id={id} />
              ))}
            </div>

            {/* 跨盘跳过项 */}
            {preview.skipped.length > 0 && (
              <>
                <h4 className="text-sm font-medium mb-2 mt-4 flex items-center gap-1">
                  <Ban className="w-3.5 h-3.5 text-muted-foreground" />
                  跨挂载点重复（跳过）
                </h4>
                <div className="space-y-1">
                  {preview.skipped.map((s) => (
                    <SkippedRow key={s.file_hash} skipped={s} />
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* loading 态 */}
        {loading && !isKeepAll && (
          <div className="mx-6 p-4 text-center text-sm text-muted-foreground">
            正在计算预览...
          </div>
        )}

        {/* 统计栏 */}
        {!isKeepAll && preview && (
          <div className="mx-6 px-3 py-2 rounded bg-muted/30 text-xs flex items-center justify-between">
            <span>
              预计删除 <strong className="text-destructive">{deletedCount}</strong> 项
            </span>
            <span>
              释放 <strong>{formatBytes(freedBytes)}</strong>
            </span>
            <span className="text-muted-foreground">
              跳过 {skippedCount} 组（跨盘）
            </span>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            onClick={handleNext}
            disabled={!isKeepAll && (loading || deletedCount === 0)}
            data-testid="dedupe-preview-next"
          >
            {isKeepAll ? '确认（关闭）' : '下一步 →'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── 子组件 ──

function PreviewRow({ type, id }: { type: 'keep' | 'delete'; id: number }) {
  const Icon = type === 'keep' ? CheckCircle2 : XCircle;
  const text = type === 'keep' ? '保留' : '删除';
  return (
    <div
      className={cn(
        'flex items-center gap-2 text-xs px-2 py-1 rounded',
        type === 'delete' ? 'bg-destructive/5 text-destructive' : 'bg-green-500/5 text-green-600',
      )}
    >
      <Icon className="w-3 h-3 flex-shrink-0" />
      <span className="font-medium w-8">{text}</span>
      <span className="text-muted-foreground">id={id}</span>
    </div>
  );
}

function SkippedRow({ skipped }: { skipped: DedupeSkipped }) {
  return (
    <div
      className="flex items-center gap-2 text-xs px-2 py-1 rounded bg-muted/30"
      title="跨挂载点重复，默认保留以防误删备份"
    >
      <Ban className="w-3 h-3 text-muted-foreground flex-shrink-0" />
      <span className="font-mono">{skipped.file_hash}</span>
      <span className="text-muted-foreground truncate">
        ({skipped.item_ids.length} 项 · 跨盘 · 跳过)
      </span>
    </div>
  );
}

const EMPTY_PREVIEW: DedupeResponse = {
  deleted_ids: [],
  kept_ids: [],
  skipped: [],
  failed: [],
  freed_bytes: 0,
  thumbnail_cleanup_warnings: 0,
  note: 'no-op',
};
