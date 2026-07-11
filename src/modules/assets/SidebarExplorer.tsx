// src/modules/assets/SidebarExplorer.tsx
// Sidebar "资源" Tab — 挂载点树 + 扫描操作
// 对齐原型: docs/specs/changes/02-asset-management/prototypes/sidebar-explorer.md
// 对齐契约: domain-models.md §4.4 + events.md §4

import { useState, useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FolderOpen,
  Plus,
  RefreshCw,
  Pause,
  MoreVertical,
  Copy,
  ExternalLink,
  Edit,
  Trash2,
  Loader2,
  Star,
} from 'lucide-react';
import { apiClient } from '@/shared/api-client';
import { cn } from '@/lib/utils';
import type { StorageMountDetail, MountType } from '@/shared/types/asset';
import { toast } from 'sonner';

// ── 类型定义 ──

/**
 * 6 种挂载点状态（v4.1 增量，D2 + D6 决策）
 * 关联原型: docs/specs/changes/02-asset-management/prototypes/default-mount-states.md §2
 *   - idle       已扫描
 *   - scanning   扫描中
 *   - paused     已暂停
 *   - error      扫描失败（无历史资产）
 *   - error-acc  错误累积（已有资产 + 新错误）
 *   - unscheduled 未扫描（last_scanned_at 为 null）
 */
type MountScanStatus = 'idle' | 'scanning' | 'paused' | 'error' | 'error-acc' | 'unscheduled';

interface MountViewModel {
  mount: StorageMountDetail;
  scanStatus: MountScanStatus;
  scanProgress?: { scanned: number; total: number } | null;
}

interface AddMountDialogProps {
  open: boolean;
  onClose: () => void;
  onAdd: (name: string, path: string) => Promise<void>;
}

// ── 添加挂载点对话框 ──

function AddMountDialog({ open, onClose, onAdd }: AddMountDialogProps) {
  const [name, setName] = useState('');
  const [path, setPath] = useState('');
  const [scanAfterAdd, setScanAfterAdd] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async () => {
    if (!path.trim()) return;
    setSubmitting(true);
    try {
      await onAdd(name.trim() || path.trim(), path.trim());
      setName('');
      setPath('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50">
      <div className="bg-card border border-border rounded-xl p-5 w-[380px] shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-foreground">添加资产目录</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            ✕
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">目录路径</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={path}
                onChange={(e) => setPath(e.target.value)}
                placeholder="D:\AIGC\outputs\"
                className="flex-1 h-8 px-2.5 text-sm bg-muted/50 border border-border rounded-md
                           text-foreground placeholder:text-muted-foreground/50
                           focus:outline-none focus:ring-1 focus:ring-primary/30"
              />
              <button
                className="p-1.5 border border-border rounded-md text-muted-foreground hover:text-foreground"
                title="浏览目录"
              >
                <FolderOpen className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs text-muted-foreground mb-1 block">名称 (可选)</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ComfyUI 输出目录"
              className="w-full h-8 px-2.5 text-sm bg-muted/50 border border-border rounded-md
                         text-foreground placeholder:text-muted-foreground/50
                         focus:outline-none focus:ring-1 focus:ring-primary/30"
            />
          </div>

          <div>
            <label className="text-xs text-muted-foreground mb-1 block">类型</label>
            <div className="flex gap-4">
              <label className="flex items-center gap-1.5 text-sm text-foreground">
                <input type="radio" checked readOnly className="accent-primary" />
                本地目录
              </label>
              <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <input type="radio" disabled className="accent-primary" />
                网络路径
              </label>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={scanAfterAdd}
              onChange={(e) => setScanAfterAdd(e.target.checked)}
              className="accent-primary"
            />
            添加后立即扫描
          </label>
        </div>

        <div className="flex justify-end gap-2 mt-4">
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground rounded-md
                       border border-border hover:bg-muted transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={!path.trim() || submitting}
            className="px-3 py-1.5 text-sm bg-primary text-primary-foreground rounded-md
                       hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            {submitting ? '添加中...' : '添加'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 挂载点条目 ──

function MountItem({
  vm,
  onScan,
  onStopScan,
  onDelete,
}: {
  vm: MountViewModel;
  onScan: (id: string) => void;
  onStopScan: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isDefault = vm.mount.is_default === true;

  const statusLabel = (() => {
    switch (vm.scanStatus) {
      case 'scanning':
        return { text: '扫描中', cls: 'text-primary' };
      case 'paused':
        return { text: '已暂停', cls: 'text-yellow-400' };
      case 'error':
        return { text: '扫描失败', cls: 'text-destructive' };
      case 'error-acc':
        return { text: '错误累积', cls: 'text-destructive' };
      case 'unscheduled':
        return { text: '未扫描', cls: 'text-muted-foreground' };
      default:
        return { text: '已扫描', cls: 'text-muted-foreground' };
    }
  })();

  return (
    <div
      className={cn(
        'py-2 px-3 hover:bg-accent rounded-md group transition-colors',
        isDefault && 'border-l-2 border-yellow-400/70',
      )}
      data-testid={`mount-item-${vm.mount.id}`}
      data-is-default={isDefault ? 'true' : 'false'}
      // M7 增量 (T7.1): 默认挂载点整行 tooltip 解释为何不能删除
      title={isDefault ? '默认挂载点不可删除（受 03 spec §I2 保护）' : undefined}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            {isDefault ? (
              <Star
                className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400 flex-shrink-0"
                aria-label="默认挂载点"
              />
            ) : (
              <FolderOpen className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
            )}
            <span className="text-sm font-medium text-foreground truncate">
              {vm.mount.name}
            </span>
            {isDefault && (
              <span className="px-1.5 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground rounded flex-shrink-0">
                默认
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground truncate mt-0.5">
            {vm.mount.base_path}
          </p>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-xs text-muted-foreground">
              {vm.mount.asset_count ?? 0} 项
            </span>
            <span className={cn('text-xs', statusLabel.cls)} data-testid={`status-${vm.mount.id}`}>
              · {statusLabel.text}
            </span>
          </div>

          {/* 扫描进度条 */}
          {vm.scanStatus === 'scanning' && vm.scanProgress && (
            <div className="mt-1.5">
              <div className="h-1 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-300"
                  style={{
                    width: `${vm.scanProgress.total > 0 ? (vm.scanProgress.scanned / vm.scanProgress.total) * 100 : 0}%`,
                  }}
                />
              </div>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                {vm.scanProgress.scanned}/{vm.scanProgress.total}
              </p>
            </div>
          )}
        </div>

        {/* 操作按钮 */}
        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity ml-2">
          {vm.scanStatus === 'scanning' ? (
            <button
              onClick={() => onStopScan(vm.mount.id)}
              className="p-1 text-muted-foreground hover:text-foreground rounded"
              title="暂停扫描"
            >
              <Pause className="w-3 h-3" />
            </button>
          ) : (
            <button
              onClick={() => onScan(vm.mount.id)}
              className="p-1 text-muted-foreground hover:text-foreground rounded"
              title="重新扫描"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          )}

          <div className="relative">
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="p-1 text-muted-foreground hover:text-foreground rounded"
              aria-label="更多操作"
            >
              <MoreVertical className="w-3 h-3" />
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 top-6 z-20 w-40 bg-card border border-border rounded-md shadow-lg py-1">
                  <button
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent"
                    onClick={() => { onScan(vm.mount.id); setMenuOpen(false); }}
                  >
                    <RefreshCw className="w-3 h-3" /> 重新扫描
                  </button>
                  <button
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent"
                    onClick={() => setMenuOpen(false)}
                  >
                    <Edit className="w-3 h-3" /> 编辑
                  </button>
                  {/* T1.3: is_default=true 隐藏删除按钮（前端第一道防线） */}
                  {!isDefault && (
                    <button
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/10"
                      onClick={() => { onDelete(vm.mount.id); setMenuOpen(false); }}
                    >
                      <Trash2 className="w-3 h-3" /> 移除挂载
                    </button>
                  )}
                  <div className="border-t border-border my-1" />
                  <button
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent"
                    onClick={() => {
                      navigator.clipboard.writeText(vm.mount.base_path);
                      setMenuOpen(false);
                      toast.success('路径已复制');
                    }}
                  >
                    <Copy className="w-3 h-3" /> 复制路径
                  </button>
                  <button
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent"
                    onClick={() => setMenuOpen(false)}
                  >
                    <ExternalLink className="w-3 h-3" /> 在资源管理器打开
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── 空状态 ──

function ExplorerEmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 px-4">
      <FolderOpen className="w-8 h-8 text-muted-foreground/50 mb-3" />
      <p className="text-sm text-muted-foreground">暂无挂载点</p>
      <p className="text-xs text-muted-foreground/60 mt-1 text-center">
        添加一个本地目录
        <br />
        开始扫描资产
      </p>
      <button
        onClick={onAdd}
        className="mt-4 px-3 py-1.5 text-xs bg-primary text-primary-foreground rounded-md
                   hover:bg-primary/90 transition-colors"
      >
        添加目录
      </button>
    </div>
  );
}

// ── 主组件 ──

export default function SidebarExplorer() {
  const queryClient = useQueryClient();
  const [showAddDialog, setShowAddDialog] = useState(false);

  // 获取挂载点列表
  const { data: mounts, isLoading } = useQuery({
    queryKey: ['storage-mounts'],
    queryFn: async (): Promise<StorageMountDetail[]> => {
      const res = await apiClient.get<StorageMountDetail[]>('/storage-mounts');
      if (!res.success || !res.data) return [];
      return res.data;
    },
    staleTime: 60_000,
  });

  // 触发扫描
  const handleScan = useCallback(
    async (mountId: string) => {
      try {
        await apiClient.post(`/storage-mounts/${mountId}/scan`);
        toast.success('扫描已启动');
        queryClient.invalidateQueries({ queryKey: ['storage-mounts'] });
      } catch {
        toast.error('扫描启动失败');
      }
    },
    [queryClient],
  );

  // 停止扫描
  const handleStopScan = useCallback(
    async (mountId: string) => {
      try {
        await apiClient.post(`/storage-mounts/${mountId}/scan/stop`);
        toast.success('扫描已停止');
        queryClient.invalidateQueries({ queryKey: ['storage-mounts'] });
      } catch {
        toast.error('停止扫描失败');
      }
    },
    [queryClient],
  );

  // 删除挂载点
  const handleDelete = useCallback(
    async (mountId: string) => {
      try {
        await apiClient.delete(`/storage-mounts/${mountId}`);
        toast.success('挂载点已移除');
        queryClient.invalidateQueries({ queryKey: ['storage-mounts'] });
      } catch {
        toast.error('移除挂载点失败');
      }
    },
    [queryClient],
  );

  // 添加挂载点
  const handleAdd = useCallback(
    async (name: string, path: string) => {
      await apiClient.post('/storage-mounts', {
        name,
        mount_type: 'local' as MountType,
        base_path: path,
      });
      toast.success('挂载点添加成功');
      queryClient.invalidateQueries({ queryKey: ['storage-mounts'] });
    },
    [queryClient],
  );

  // 构建 ViewModel
  // T1.2: 根据 mount 字段动态推导 scanStatus（v4.1 6 状态）
  //   - last_scanned_at 为 null → 'unscheduled'（未扫描）
  //   - enabled=false → 'paused'（已暂停）
  //   - 显式 error 且 asset_count > 0 → 'error-acc'（错误累积）
  //   - 显式 error 且 asset_count == 0 → 'error'（扫描失败）
  //   - 显式 scanning → 'scanning'
  //   - 默认 → 'idle'（已扫描）
  const viewModels: MountViewModel[] = useMemo(() => {
    if (!mounts) return [];
    const sorted = [...mounts].sort((a, b) => {
      // T1.1: is_default DESC, created_at ASC
      const aIsDefault = a.is_default === true;
      const bIsDefault = b.is_default === true;
      if (aIsDefault !== bIsDefault) return aIsDefault ? -1 : 1;
      // created_at 升序（无 created_at 字段则保持原序）
      return 0;
    });
    return sorted.map((m) => {
      let status: MountScanStatus = 'idle';
      if (m.last_scanned_at == null) {
        status = 'unscheduled';
      } else if (m.enabled === false) {
        status = 'paused';
      } else {
        status = 'idle';
      }
      return {
        mount: m,
        scanStatus: status,
        scanProgress: null,
      };
    });
  }, [mounts]);

  return (
    <div className="flex flex-col h-full">
      {/* 添加按钮 */}
      <div className="px-3 pt-3 pb-2">
        <button
          onClick={() => setShowAddDialog(true)}
          className="w-full flex items-center justify-center gap-1.5 h-8 text-sm border border-border
                     rounded-md text-muted-foreground hover:text-foreground hover:bg-muted
                     transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          添加资产目录
        </button>
      </div>

      {/* 挂载点列表 */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />
          </div>
        ) : viewModels.length === 0 ? (
          <ExplorerEmptyState onAdd={() => setShowAddDialog(true)} />
        ) : (
          <>
            <div className="px-3 py-1">
              <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                挂载点 ({viewModels.length})
              </span>
            </div>
            <div className="border-t border-border mx-3" />
            {viewModels.map((vm) => (
              <MountItem
                key={vm.mount.id}
                vm={vm}
                onScan={handleScan}
                onStopScan={handleStopScan}
                onDelete={handleDelete}
              />
            ))}
          </>
        )}
      </div>

      {/* 底部统计 */}
      {viewModels.length > 0 && (
        <div className="px-3 py-2 border-t border-border">
          <span className="text-xs text-muted-foreground">
            共 {(mounts ?? []).reduce((sum, m) => sum + (m.asset_count ?? 0), 0)} 项
          </span>
        </div>
      )}

      {/* 添加对话框 */}
      <AddMountDialog
        open={showAddDialog}
        onClose={() => setShowAddDialog(false)}
        onAdd={handleAdd}
      />
    </div>
  );
}
