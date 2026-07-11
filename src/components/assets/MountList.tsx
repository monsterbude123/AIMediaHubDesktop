// src/components/assets/MountList.tsx
// 存储目录管理页面 — 列表 + 添加/编辑/删除/扫描/验证

import { useState, useCallback } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  useStorageMounts,
  useScanMount,
  useVerifyMount,
  useDeleteMount,
} from '@/shared/hooks/useStorageMounts';
import { MountCard } from '@/components/assets/MountCard';
import { MountDialog } from '@/components/assets/MountDialog';
import { LoadingSkeleton } from '@/components/assets/LoadingSkeleton';
import type { StorageMountDetail } from '@/shared/types/asset';

export function MountList() {
  const { data: mounts, isLoading, isError, refetch } = useStorageMounts();
  const scanMount = useScanMount();
  const verifyMount = useVerifyMount();
  const deleteMount = useDeleteMount();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingMount, setEditingMount] = useState<StorageMountDetail | undefined>(undefined);

  const handleAdd = useCallback(() => {
    setEditingMount(undefined);
    setDialogOpen(true);
  }, []);

  const handleEdit = useCallback((mount: StorageMountDetail) => {
    setEditingMount(mount);
    setDialogOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setDialogOpen(false);
    setEditingMount(undefined);
  }, []);

  const handleScan = useCallback(
    (id: string) => {
      scanMount.mutate(id);
    },
    [scanMount],
  );

  const handleVerify = useCallback(
    (id: string) => {
      verifyMount.mutate(id);
    },
    [verifyMount],
  );

  const handleDelete = useCallback(
    (id: string) => {
      deleteMount.mutate(id);
    },
    [deleteMount],
  );

  return (
    <div className="flex flex-col h-full gap-4 p-4">
      {/* 顶部 Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-foreground">存储目录管理</h1>
        <Button onClick={handleAdd} size="sm">
          <Plus className="w-4 h-4 mr-1" />
          添加目录
        </Button>
      </div>

      {/* 主内容区 */}
      <div className="flex-1 overflow-auto">
        {/* 加载状态 */}
        {isLoading && <LoadingSkeleton count={3} />}

        {/* 错误状态 */}
        {isError && !isLoading && (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <p className="text-muted-foreground">加载存储目录失败</p>
            <Button variant="outline" onClick={() => refetch()} size="sm">
              重试
            </Button>
          </div>
        )}

        {/* 空状态 */}
        {!isLoading && !isError && (!mounts || mounts.length === 0) && (
          <div className="flex flex-col items-center justify-center py-20 gap-2">
            <p className="text-muted-foreground">暂无存储目录，点击上方按钮添加</p>
          </div>
        )}

        {/* 列表 */}
        {!isLoading && !isError && mounts && mounts.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {mounts.map((m) => (
              <MountCard
                key={m.id}
                mount={m}
                onScan={handleScan}
                onVerify={handleVerify}
                onEdit={handleEdit}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </div>

      {/* 添加/编辑对话框 */}
      <MountDialog
        open={dialogOpen}
        onClose={handleClose}
        mount={editingMount}
      />
    </div>
  );
}
