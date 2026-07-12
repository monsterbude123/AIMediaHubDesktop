// src/api/diagnostic.ts
// 15-bottom-panel-problems: 4 端点类型化封装 + 统一错误处理
// Authority: docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md §1-3
// 复用 19 既有 diagnosticsApiClient（baseUrl = /api）以保持 18 端点一致性

import { diagnosticsApiClient } from '@/shared/api-client';
import type {
  DiagnosticIssue,
  GetIssuesResponse,
  DeleteIssueResponse,
  DeleteResolvedResponse,
} from '@/types/diagnostic';

/** 自定义错误类，承载 18 业务码 + HTTP 状态 */
export class DiagnosticApiError extends Error {
  constructor(
    public code: string,
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'DiagnosticApiError';
  }
}

/** 统一错误处理：将任意错误规范化为 DiagnosticApiError */
export function handleDiagnosticError(e: unknown): DiagnosticApiError {
  if (e instanceof DiagnosticApiError) return e;

  // ApiRequestError（来自 ApiClient）形状：{code, severity, message, status, requestId}
  if (e && typeof e === 'object' && 'status' in e) {
    const err = e as { code?: number; message?: string; status?: number };
    return new DiagnosticApiError(
      String(err.code ?? 'DIAG_UNKNOWN'),
      err.status ?? 0,
      err.message ?? String(e),
    );
  }

  return new DiagnosticApiError('DIAG_UNKNOWN', 0, String(e));
}

/** GET /api/diagnostics/issues — 列出问题 */
export async function getIssues(): Promise<GetIssuesResponse> {
  const res = await diagnosticsApiClient.get<GetIssuesResponse>(
    '/diagnostics/issues',
  );
  if (!res.success || !res.data) {
    // ponytail: ApiResponse.error.code 是 number，DiagnosticApiError 期望 string code；
    // ApiResponse 本身不携带 HTTP status（仅 success/data/error/request_id），
    // 这里使用 ApiRequestError.status 兼容未捕获路径
    // | 触发条件: 契约扩展如提供 status 字段 | 添加日期: 2026-07-12
    throw new DiagnosticApiError(
      res.error?.code != null ? String(res.error.code) : 'DIAG_UNKNOWN',
      0,
      res.error?.message ?? '获取诊断问题失败',
    );
  }
  return res.data;
}

/** DELETE /api/diagnostics/issues/{id} — 删除单条（V2 预留） */
export async function deleteIssue(id: string): Promise<DeleteIssueResponse> {
  const res = await diagnosticsApiClient.delete<DeleteIssueResponse>(
    `/diagnostics/issues/${encodeURIComponent(id)}`,
  );
  if (!res.success || !res.data) {
    throw new DiagnosticApiError(
      res.error?.code != null ? String(res.error.code) : 'DIAG_UNKNOWN',
      0,
      res.error?.message ?? '删除问题失败',
    );
  }
  return res.data;
}

/** DELETE /api/diagnostics/issues?resolved=true — 批量清除已解决 */
export async function clearResolvedIssues(): Promise<DeleteResolvedResponse> {
  // ApiClient.delete 仅接 path，query 串需手动拼接（与 logsApi.export 同模式）
  const base = (
    diagnosticsApiClient as unknown as { config: { baseUrl: string } }
  ).config.baseUrl.replace(/\/$/, '');
  const url = `${base}/diagnostics/issues?resolved=true`;
  const fetchRes = await fetch(url, { method: 'DELETE' });
  if (!fetchRes.ok) {
    throw new DiagnosticApiError(
      `HTTP_${fetchRes.status}`,
      fetchRes.status,
      `清除已解决诊断问题失败: HTTP ${fetchRes.status}`,
    );
  }
  // ponytail: MSW handler 与 ApiClient 都按 ApiResponse<T> 包装响应
  // （{ success, data, request_id }），需显式取 .data 与契约类型对齐
  // | 触发条件: 后端若改为裸响应（无 success/data 包装）需调整 | 添加日期: 2026-07-12
  const wrapped = (await fetchRes.json()) as {
    success: boolean;
    data?: DeleteResolvedResponse;
  };
  return wrapped.data ?? { deleted: 0 };
}

/** GET /api/diagnostics/export — 导出诊断包（解析 Content-Disposition 头） */
export async function exportDiagnosticBundle(): Promise<{
  filename: string;
  blob: Blob;
}> {
  const base = (
    diagnosticsApiClient as unknown as { config: { baseUrl: string } }
  ).config.baseUrl.replace(/\/$/, '');
  const url = `${base}/diagnostics/export`;
  const res = await fetch(url, { method: 'GET' });

  if (!res.ok) {
    throw new DiagnosticApiError(
      `HTTP_${res.status}`,
      res.status,
      `导出诊断包失败: HTTP ${res.status}`,
    );
  }

  const contentDisposition = res.headers.get('content-disposition') ?? '';
  const filenameMatch = contentDisposition.match(/filename="?([^";]+)"?/);
  // fallback: amh-diagnostic-{YYYYMMDD-HHmmss}.zip
  const now = new Date();
  const ts =
    now.getFullYear().toString() +
    String(now.getMonth() + 1).padStart(2, '0') +
    String(now.getDate()).padStart(2, '0') +
    '-' +
    String(now.getHours()).padStart(2, '0') +
    String(now.getMinutes()).padStart(2, '0') +
    String(now.getSeconds()).padStart(2, '0');
  const filename = filenameMatch?.[1] ?? `amh-diagnostic-${ts}.zip`;

  const blob = await res.blob();
  return { filename, blob };
}

/** 暴露类型供消费方 */
export type { DiagnosticIssue, GetIssuesResponse, DeleteIssueResponse, DeleteResolvedResponse };
