// src/shared/api/asset/dedupe.ts
// 25-asset-deduplication T9: 去重 API 客户端
//
// 对齐契约: docs/contracts/changes/25-asset-deduplication/api-contracts.md §1-3
// 端点:
//   - GET  /api/v1/assets/duplicates?file_type=&page=&page_size=
//   - POST /api/v1/assets/dedupe  { strategy, file_type?, preview? }
//
// 类型: src/shared/types/asset.ts (DuplicateGroupList, DedupeResponse, DedupeStrategy)

import { apiClient } from '@/shared/api-client';
import type {
  DuplicateGroupList,
  DedupeRequest,
  DedupeResponse,
  DedupeStrategy,
} from '@/shared/types/asset';

// ponytail: API 调用统一 throw Error（ApiClient 自身已转 ApiRequestError） | 触发条件: API 调用层重构 | 添加日期: 2026-07-19

/**
 * GET /api/v1/assets/duplicates — 查询重复组
 * @param fileType CSV, e.g. "image,video"（缺省 → 后端用 image,video）
 * @param page 默认 1
 * @param pageSize 默认 50（1-100）
 */
export async function getDuplicateGroups(
  fileType?: string,
  page = 1,
  pageSize = 50,
): Promise<DuplicateGroupList> {
  const res = await apiClient.get<DuplicateGroupList>('/assets/duplicates', {
    file_type: fileType,
    page,
    page_size: pageSize,
  });
  if (!res.success || !res.data) {
    throw new Error(res.error?.message ?? '获取重复组失败');
  }
  return res.data;
}

/** POST /api/v1/assets/dedupe { preview: true } — 预览去重（不改 DB） */
export async function previewDedupe(
  strategy: DedupeStrategy,
  fileType?: string,
): Promise<DedupeResponse> {
  return postDedupe({ strategy, file_type: fileType, preview: true });
}

/** POST /api/v1/assets/dedupe { preview: false } — 实际执行去重 */
export async function executeDedupe(
  strategy: DedupeStrategy,
  fileType?: string,
): Promise<DedupeResponse> {
  return postDedupe({ strategy, file_type: fileType, preview: false });
}

// ── 私有工具 ──

async function postDedupe(body: DedupeRequest): Promise<DedupeResponse> {
  const res = await apiClient.post<DedupeResponse>('/assets/dedupe', body);
  if (!res.success || !res.data) {
    throw new Error(res.error?.message ?? '去重请求失败');
  }
  return res.data;
}
