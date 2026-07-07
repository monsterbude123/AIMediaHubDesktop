// src/components/assets/MountCard.tsx
// 单条挂载点展示卡片 — 名称/路径/类型/资产数量/操作按钮

import { useCallback } from 'react';
import { Play, CheckCircle, Pencil, Trash2, HardDrive } from 'lucide-react';
import type { StorageMountDetail } from '@/shared/types/asset';

interface MountCardProps {
  mount: StorageMountDetail;
  onScan: (id: string) => void;
  onVerify: (id: string) => void;
  onEdit: (mount: StorageMountDetail) => void;
  onDelete: (id: string) => void;
}

function formatTime(iso?: string): string {
  if (!iso) return '未扫描';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '未扫描';
    return d.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '未扫描';
  }
}

export function MountCard({
  mount,
  onScan,
  onVerify,
  onEdit,
  onDelete,
}: MountCardProps) {
  const handleDelete = useCallback(() => {
    if (confirm(`确定要删除存储目录「${mount.name}」吗？此操作不可撤销。`)) {
      onDelete(mount.id);
    }
  }, [mount, onDelete]);

  return (
    <div className="bg-card/50 border border-border/50 rounded-lg p-4 flex flex-col gap-3 hover:border-border/80 transition-colors">
      {/* 顶部：名称 + 资产数量 */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <h3 className="text-sm font-medium text-foreground/80 truncate">
              {mount.name}
            </h3>
          </div>
          <p className="text-xs text-muted-foreground mt-1 truncate">
            {mount.base_path}
          </p>
        </div>
        <div className="flex-shrink-0 text-right">
          <span className="text-lg font-semibold text-foreground/80">
            {mount.asset_count ?? 0}
          </span>
          <span className="text-xs text-muted-foreground ml-1">个资产</span>
        </div>
      </div>

      {/* 中间：类型/默认 badges + 最后扫描 */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border/50 text-xs">
            {mount.mount_type}
          </span>
          {mount.is_default && (
            <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30 text-xs">
              默认
            </span>
          )}
        </div>
        <span className="text-xs text-muted-foreground truncate">
          最后扫描: {formatTime(mount.last_scanned_at)}
        </span>
      </div>

      {/* 底部：操作按钮 */}
      <div className="flex items-center gap-0.5 pt-1 border-t border-border/50">
        <button
          onClick={() => onScan(mount.id)}
          aria-label="扫描"
          title="扫描目录"
          className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-primary transition-colors"
        >
          <Play className="w-4 h-4" />
        </button>
        <button
          onClick={() => onVerify(mount.id)}
          aria-label="验证"
          title="验证路径"
          className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-primary transition-colors"
        >
          <CheckCircle className="w-4 h-4" />
        </button>
        <button
          onClick={() => onEdit(mount)}
          aria-label="编辑"
          title="编辑目录"
          className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-primary transition-colors"
        >
          <Pencil className="w-4 h-4" />
        </button>
        {!mount.is_default && (
          <button
            onClick={handleDelete}
            aria-label="删除"
            title="删除目录"
            className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-destructive transition-colors ml-auto"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
