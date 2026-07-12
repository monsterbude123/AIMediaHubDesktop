// src/hooks/useQueueData.ts
// 16-bottom-panel-queue: 任务数据拉取 Hook
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/api-contracts.md §3
// 包装 useQueueStore.fetchTasks, 自动调用 + 错误捕获
// fire-and-forget: 不阻塞 UI; 失败时由 store 设置 loadStatus='error'

import { useEffect, useRef } from 'react';
import { useQueueStore } from '@stores/queueStore';
import type { FetchTasksParams } from '@api-client/queue';

export interface UseQueueDataOptions {
  /** 启用条件: false 时不发起请求 (e.g. Tab 未激活) */
  active?: boolean;
  /** fetch 参数: status/limit */
  params?: FetchTasksParams;
  /** 挂载时自动 fetch (默认 true) */
  autoFetch?: boolean;
}

/**
 * 任务数据拉取 Hook
 * - 挂载时根据 active + autoFetch 决定是否调用 fetchTasks
 * - 失败时由 useQueueStore 自动设置 error state, UI 通过 loadStatus 渲染错误态
 * - 卸载时不主动清理 (store 全局共享)
 */
export function useQueueData(options: UseQueueDataOptions = {}): {
  refresh: () => Promise<void>;
} {
  const { active = true, params, autoFetch = true } = options;
  const lastParamsRef = useRef<FetchTasksParams | undefined>(params);

  useEffect(() => {
    if (!active || !autoFetch) return;
    // 简化: params 变化时重新拉取 (本 change 用 useQueueSortStore 排序, params 变化少)
    lastParamsRef.current = params;
    useQueueStore.getState().fetchTasks(params).catch(() => {
      // 错误已写入 store.error, 此处静默
    });
  }, [active, autoFetch, params]);

  const refresh = async (): Promise<void> => {
    try {
      await useQueueStore.getState().fetchTasks(lastParamsRef.current);
    } catch {
      // 错误已写入 store
    }
  };

  return { refresh };
}
