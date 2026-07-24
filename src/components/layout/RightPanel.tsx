// RightPanel — 右侧详情面板 (w-96)
// Phase 2: Props 化 — asset, visible, width, onClose, onResize
// 原型对齐: contract component-props.md §3

import { X } from 'lucide-react';
import type { AssetSummary } from '@shared/types/asset';

export interface RightPanelProps {
  asset: AssetSummary | null;
  visible: boolean;
  width: number;
  onClose: () => void;
  onResize: (width: number) => void;
}

function formatFileSize(bytes?: number): string {
  if (bytes == null) return '—';
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(2)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export default function RightPanel({ asset, visible, width, onClose }: RightPanelProps) {
  if (!visible) return null;

  return (
    <aside
      data-testid="right-panel"
      className="w-96 shrink-0 flex flex-col min-h-0 bg-card border-l border-border"
      style={{ width: `${width}px` }}
      role="complementary"
      aria-label="属性面板"
      tabIndex={-1}
    >
      {/* Header */}
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border-subtle">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            属性
          </span>
          {asset && (
            <span className="text-xs text-muted-foreground truncate max-w-[200px]">
              {asset.file_name}
            </span>
          )}
        </div>
        <button
          type="button"
          className="p-0.5 rounded transition-colors hover:bg-hover text-muted-foreground"
          onClick={onClose}
          aria-label="关闭"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto min-h-0 p-4">
        {!asset ? (
          <div className="flex flex-col items-center justify-center h-full gap-2">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-muted">
              <span className="text-xs text-muted-foreground">—</span>
            </div>
            <p className="text-xs text-muted-foreground">未选择资产</p>
          </div>
        ) : (
          <div className="space-y-3">
            <dl className="space-y-2">
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">文件名</dt>
                <dd className="text-xs text-foreground mt-0.5">{asset.file_name}</dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">路径</dt>
                <dd className="text-xs text-foreground mt-0.5 break-all">{asset.file_path}</dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">大小</dt>
                <dd className="text-xs text-foreground mt-0.5">{formatFileSize(asset.file_size)}</dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">类型</dt>
                <dd className="text-xs text-foreground mt-0.5">{asset.mime_type || asset.file_type}</dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </aside>
  );
}
