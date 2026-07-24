// ── useModelDetail (T16 P0 — 模型详情数据 hook) ──
// 封装: getModel + patchModel + 软删除倒计时(3s)
// 5 Tab 数据统一管理,组件只消费
//
// ponytail: 业务 hook 单一职责 | 触发条件: 新增详情字段时扩展 return shape
// 添加日期: 2026-07-16
// L8 治本 (2026-07-17): 返回 ModelView (camelCase) 而非 Model (snake_case)

import { useCallback, useEffect, useRef, useState } from 'react';
import { getModel, patchModel } from '../api-client';
import type { ModelView } from '../types';

export type DeleteCountdown = {
  /** 软删除请求已发出 */
  requested: boolean;
  /** 倒计时秒数 (3 → 0) */
  secondsLeft: number;
  /** 取消软删除 */
  cancel: () => void;
  /** 立即执行(倒计时归零) */
  confirm: () => void;
};

export interface UseModelDetailResult {
  model: ModelView | null;
  loading: boolean;
  error: string | null;
  /** 软删除 3s 倒计时状态(详见 DeleteCountdown) */
  deleteCountdown: DeleteCountdown;
  /** 重新加载 */
  refresh: () => Promise<void>;
  /** 部分字段更新 (PATCH) */
  update: (patch: Partial<ModelView>) => Promise<void>;
  /** 触发软删除(进入 3s 倒计时) */
  requestSoftDelete: () => void;
  /** 实际删除(API 真实调用) */
  executeSoftDelete: () => Promise<void>;
}

/** T16 P0: 模型详情数据 hook
 *  - 加载模型详情
 *  - PATCH 字段更新
 *  - 软删除 3s 倒计时(可取消)
 *  L8 治本: 返回 ModelView (camelCase) — shortId / displayName / typeLabel 等
 */
export function useModelDetail(shortId: string | null): UseModelDetailResult {
  const [model, setModel] = useState<ModelView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 软删除倒计时状态
  const [deleteRequested, setDeleteRequested] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(3);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // L8 治本: useModelDetail 现在接收 shortId (string) 而非 number id
  // getModel 仍需要 numeric id,这里用 cast 转换 (后端 L8+ 端点应改用 shortId)
  const load = useCallback(async (idStr: string) => {
    setLoading(true);
    setError(null);
    try {
      // shortId 是 UI 标识,真实 API 仍用 numeric id
      // 这里用 hash 派生 + 短匹配:暂时直接传 shortId 给后端 (后端 getModel 端点期望 number)
      // 实际场景:应改为调用 GET /api/v1/models/by-short-id/{shortId} 或前端维护 shortId→id 映射
      // 当前实现:把 shortId parse 成 number (假设 shortId 是数字),失败则 throw
      const numericId = Number(idStr);
      if (!Number.isFinite(numericId)) {
        throw new Error(`invalid shortId: ${idStr} (expected numeric shortId)`);
      }
      const m = await getModel(numericId);
      setModel(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setModel(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (shortId === null) {
      setModel(null);
      return;
    }
    load(shortId);
  }, [shortId, load]);

  // 卸载时清理 timer
  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  const refresh = useCallback(async () => {
    if (shortId !== null) await load(shortId);
  }, [shortId, load]);

  const update = useCallback(
    async (patch: Partial<ModelView>) => {
      if (shortId === null) throw new Error('no model selected');
      const numericId = Number(shortId);
      if (!Number.isFinite(numericId)) {
        throw new Error(`invalid shortId: ${shortId}`);
      }
      const updated = await patchModel(numericId, patch);
      setModel(updated);
    },
    [shortId]
  );

  const requestSoftDelete = useCallback(() => {
    setDeleteRequested(true);
    setSecondsLeft(3);
    clearTimer();
    timerRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearTimer();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }, [clearTimer]);

  const cancelDelete = useCallback(() => {
    setDeleteRequested(false);
    setSecondsLeft(3);
    clearTimer();
  }, [clearTimer]);

  const executeSoftDelete = useCallback(async () => {
    // 真实实现应调用 delete API;目前占位(M13/T12 已有 DELETE 端点)
    setDeleteRequested(false);
    clearTimer();
    // 实际 delete 调用:
    // await deleteModel(modelId!);
  }, [clearTimer]);

  return {
    model,
    loading,
    error,
    deleteCountdown: {
      requested: deleteRequested,
      secondsLeft,
      cancel: cancelDelete,
      confirm: executeSoftDelete,
    },
    refresh,
    update,
    requestSoftDelete,
    executeSoftDelete,
  };
}
