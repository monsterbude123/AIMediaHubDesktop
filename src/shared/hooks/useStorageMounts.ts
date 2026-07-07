// src/shared/hooks/useStorageMounts.ts
// StorageMount CRUD hooks — React Query 封装（useQuery + useMutation）

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiClient } from '@/shared/api-client';
import type {
  StorageMountDetail,
  CreateMountRequest,
  UpdateMountRequest,
  VerifyResult,
} from '@/shared/types/asset';

// ── Query: 获取挂载点列表 ──

export function useStorageMounts() {
  return useQuery({
    queryKey: ['storage-mounts'],
    queryFn: async (): Promise<StorageMountDetail[]> => {
      const res = await apiClient.get<StorageMountDetail[]>('/storage-mounts');
      if (!res.success || !res.data) {
        throw new Error(res.error?.message ?? '获取存储目录列表失败');
      }
      return res.data;
    },
    staleTime: 30_000,
  });
}

// ── Mutation: 创建挂载点 ──

export function useCreateMount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (req: CreateMountRequest): Promise<StorageMountDetail> => {
      const res = await apiClient.post<StorageMountDetail>('/storage-mounts', req);
      if (!res.success || !res.data) {
        throw new Error(res.error?.message ?? '创建存储目录失败');
      }
      return res.data;
    },
    onSuccess: () => {
      toast.success('存储目录创建成功');
      queryClient.invalidateQueries({ queryKey: ['storage-mounts'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || '创建存储目录失败');
    },
  });
}

// ── Mutation: 更新挂载点 ──

export function useUpdateMount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: UpdateMountRequest;
    }): Promise<StorageMountDetail> => {
      const res = await apiClient.put<StorageMountDetail>(
        `/storage-mounts/${id}`,
        data,
      );
      if (!res.success || !res.data) {
        throw new Error(res.error?.message ?? '更新存储目录失败');
      }
      return res.data;
    },
    onSuccess: () => {
      toast.success('存储目录更新成功');
      queryClient.invalidateQueries({ queryKey: ['storage-mounts'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || '更新存储目录失败');
    },
  });
}

// ── Mutation: 删除挂载点 ──

export function useDeleteMount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      const res = await apiClient.delete<null>(`/storage-mounts/${id}`);
      if (!res.success) {
        throw new Error(res.error?.message ?? '删除存储目录失败');
      }
    },
    onSuccess: () => {
      toast.success('存储目录已删除');
      queryClient.invalidateQueries({ queryKey: ['storage-mounts'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || '删除存储目录失败');
    },
  });
}

// ── Mutation: 验证挂载点 ──

export function useVerifyMount() {
  return useMutation({
    mutationFn: async (id: string): Promise<VerifyResult> => {
      const res = await apiClient.post<VerifyResult>(
        `/storage-mounts/${id}/verify`,
      );
      if (!res.success || !res.data) {
        throw new Error(res.error?.message ?? '验证存储目录失败');
      }
      return res.data;
    },
    onSuccess: (data: VerifyResult) => {
      if (data.status === 'ok') {
        toast.success(`验证通过: ${data.message}`);
      } else {
        toast.error(`验证失败: ${data.message}`);
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || '验证存储目录失败');
    },
  });
}

// ── Mutation: 扫描挂载点 ──

export function useScanMount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<{ scan_id: string }> => {
      const res = await apiClient.post<{ scan_id: string }>(
        `/storage-mounts/${id}/scan`,
      );
      if (!res.success || !res.data) {
        throw new Error(res.error?.message ?? '启动扫描失败');
      }
      return res.data;
    },
    onSuccess: () => {
      toast.success('扫描已启动');
      // 触发 scan:completed 事件通知 AssetsPage 刷新
      window.dispatchEvent(new CustomEvent('scan:completed'));
      queryClient.invalidateQueries({ queryKey: ['storage-mounts'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || '启动扫描失败');
    },
  });
}
