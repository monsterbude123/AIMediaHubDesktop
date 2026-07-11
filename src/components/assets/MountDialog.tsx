// src/components/assets/MountDialog.tsx
// 添加/编辑存储目录对话框 — 表单 + 验证 + 提交

import { useState, useEffect, useCallback, type FormEvent } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCreateMount, useUpdateMount } from '@/shared/hooks/useStorageMounts';
import type { StorageMountDetail, MountType } from '@/shared/types/asset';

interface MountDialogProps {
  open: boolean;
  onClose: () => void;
  mount?: StorageMountDetail;
}

export function MountDialog({ open, onClose, mount }: MountDialogProps) {
  const isEdit = !!mount;

  const [name, setName] = useState('');
  const [mountType] = useState<MountType>('local');
  const [basePath, setBasePath] = useState('');
  const [errors, setErrors] = useState<{ name?: string; path?: string }>({});

  const createMount = useCreateMount();
  const updateMount = useUpdateMount();

  // 打开时回填编辑数据
  useEffect(() => {
    if (open) {
      if (mount) {
        setName(mount.name);
        setBasePath(mount.base_path);
      } else {
        setName('');
        setBasePath('');
      }
      setErrors({});
    }
  }, [open, mount]);

  const validate = useCallback((): boolean => {
    const next: { name?: string; path?: string } = {};
    if (!name.trim()) {
      next.name = '名称不能为空';
    }
    if (!basePath.trim()) {
      next.path = '路径不能为空';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }, [name, basePath]);

  const handleSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      if (!validate()) return;

      try {
        if (isEdit && mount) {
          await updateMount.mutateAsync({
            id: mount.id,
            data: { name: name.trim(), base_path: basePath.trim() },
          });
        } else {
          await createMount.mutateAsync({
            name: name.trim(),
            mount_type: mountType,
            base_path: basePath.trim(),
          });
        }
        onClose();
      } catch {
        // 错误由 mutation 的 onError 处理
      }
    },
    [validate, isEdit, mount, name, basePath, mountType, createMount, updateMount, onClose],
  );

  const isPending = createMount.isPending || updateMount.isPending;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-md bg-slate-900 border-slate-700/50 text-slate-200">
        <DialogHeader>
          <DialogTitle className="text-slate-100">
            {isEdit ? '编辑存储目录' : '添加存储目录'}
          </DialogTitle>
          <DialogDescription className="text-slate-400">
            {isEdit
              ? '修改存储目录的名称或路径'
              : '添加一个新的本地存储目录用于资产管理'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* 名称 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="mount-name" className="text-slate-300">
              名称
            </Label>
            <Input
              id="mount-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={255}
              placeholder="例如：本地图片库"
              className="bg-slate-800 border-slate-700 text-slate-200 placeholder:text-slate-500"
              aria-invalid={!!errors.name}
            />
            {errors.name && (
              <p className="text-xs text-red-400">{errors.name}</p>
            )}
          </div>

          {/* 挂载类型 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="mount-type" className="text-slate-300">
              挂载类型
            </Label>
            <select
              id="mount-type"
              value={mountType}
              disabled
              className="h-8 w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-sm text-slate-400 outline-none cursor-not-allowed"
            >
              <option value="local">本地目录 (local)</option>
            </select>
            <p className="text-xs text-slate-500">Phase 1 仅支持本地目录</p>
          </div>

          {/* 本地路径 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="mount-path" className="text-slate-300">
              本地路径
            </Label>
            <Input
              id="mount-path"
              value={basePath}
              onChange={(e) => setBasePath(e.target.value)}
              placeholder="/home/user/images"
              className="bg-slate-800 border-slate-700 text-slate-200 placeholder:text-slate-500"
              aria-invalid={!!errors.path}
            />
            {errors.path && (
              <p className="text-xs text-red-400">{errors.path}</p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
              className="border-slate-700 text-slate-300 hover:bg-slate-800"
            >
              取消
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? '提交中...' : isEdit ? '保存' : '创建'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
