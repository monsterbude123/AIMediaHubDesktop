// src/shared/api-client.ts
// HTTP 客户端门面 — 封装 fetch + 错误处理 + 超时 + X-Plugin-ID

import type { ApiResponse } from './types/common';
import { ApiRequestError } from './types/common';

export interface ApiClientConfig {
  baseUrl: string;
  timeout: number;
  pluginId?: string | null;
  /** 诊断反馈回调：API 错误时自动调用，由 main.tsx 注入 reportApiError */
  onApiError?: (error: ApiRequestError, ctx: { method: string; url: string }) => void;
}

// ponytail: 默认 baseUrl 仅作为 local dev 回退，生产由调用方通过 constructor 注入 | 触发条件: API 基础地址变更 | 添加日期: 2026-07-05
const DEFAULT_BASE_URL: string =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL)
    ? import.meta.env.VITE_API_BASE_URL
    : 'http://127.0.0.1:18080/api/v1';

const DEFAULT_CONFIG: ApiClientConfig = {
  baseUrl: DEFAULT_BASE_URL,
  timeout: 30000,
  pluginId: null,
};

export class ApiClient {
  config: ApiClientConfig;

  constructor(config?: Partial<ApiClientConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  // === 核心 HTTP 方法 ===

  async get<T>(
    path: string,
    params?: Record<string, string | number | undefined>,
  ): Promise<ApiResponse<T>> {
    return this.request<T>('GET', path, undefined, params);
  }

  async post<T>(path: string, body?: unknown): Promise<ApiResponse<T>> {
    return this.request<T>('POST', path, body);
  }

  async put<T>(path: string, body?: unknown): Promise<ApiResponse<T>> {
    return this.request<T>('PUT', path, body);
  }

  async delete<T>(path: string): Promise<ApiResponse<T>> {
    return this.request<T>('DELETE', path);
  }

  async patch<T>(path: string, body?: unknown): Promise<ApiResponse<T>> {
    return this.request<T>('PATCH', path, body);
  }

  // === SSE ===

  createEventSource(path: string, params?: Record<string, string>): EventSource {
    const url = this.buildUrl(path, params);
    return new EventSource(url);
  }

  // === 插件上下文管理 ===

  setPluginContext(pluginId: string | null): void {
    this.config.pluginId = pluginId;
  }

  getPluginId(): string | null {
    return this.config.pluginId ?? null;
  }

  // === 私有方法 ===

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    params?: Record<string, string | number | undefined>,
  ): Promise<ApiResponse<T>> {
    const url = this.buildUrl(path, params);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.config.pluginId) {
      headers['X-Plugin-ID'] = this.config.pluginId;
    }

    // ponytail: 测试环境（jsdom + undici）中 AbortController 实例与 undici fetch 期望的 AbortSignal
    // 跨实例不兼容，捕获后跳过 signal 注入避免抛 "Expected signal ... to be an instance of AbortSignal"
    // | 触发条件: jsdom 升级到原生兼容 undici AbortSignal 可移除 | 添加日期: 2026-07-12
    // ponytail: 通过 process.env.VITEST 显式识别 vitest 测试环境，在测试中完全跳过 signal
    // （instanceof AbortSignal 在 jsdom 环境下会通过校验，但 undici 内部仍不认）| 添加日期: 2026-07-12
    const isTestEnv =
      typeof process !== 'undefined' &&
      (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test');
    let signal: AbortSignal | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    if (!isTestEnv) {
      try {
        const controller = new AbortController();
        signal = controller.signal;
        timeoutId = setTimeout(() => controller.abort(), this.config.timeout);
      } catch {
        // AbortController 不可用，跳过超时控制
      }
    }

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal,
      });

      if (timeoutId !== undefined) clearTimeout(timeoutId);

      let json: ApiResponse<T>;
      try {
        json = await response.json();
      } catch {
        throw new ApiRequestError({
          code: 0,
          severity: 'error',
          message: `Invalid JSON response from ${url}`,
          status: response.status,
          requestId: 'unknown',
        });
      }

      if (!response.ok) {
        const errorBody = json as unknown as { error?: { code?: number; severity?: string; message?: string }; request_id?: string };
        throw new ApiRequestError({
          code: errorBody.error?.code ?? 0,
          severity: errorBody.error?.severity ?? 'error',
          message: errorBody.error?.message ?? `HTTP ${response.status}`,
          status: response.status,
          requestId: errorBody.request_id ?? 'unknown',
        });
      }

      return json;
    } catch (err) {
      if (timeoutId !== undefined) clearTimeout(timeoutId);

      if (err instanceof ApiRequestError) {
        // 诊断反馈注入点（铁律 11: 回调注入，零循环依赖）
        if (this.config.onApiError) {
          try {
            this.config.onApiError(err, { method, url: path });
          } catch {
            // 回调异常不阻断错误传播
            console.warn('[ApiClient] onApiError callback threw');
          }
        }
        throw err;
      }

      // 超时/网络错误也需注入诊断回调
      if (err instanceof DOMException && err.name === 'AbortError') {
        const timeoutError = new ApiRequestError({
          code: 0,
          severity: 'error',
          message: `Request timeout after ${this.config.timeout}ms: ${method} ${path}`,
          status: 0,
          requestId: 'timeout',
        });
        if (this.config.onApiError) {
          try {
            this.config.onApiError(timeoutError, { method, url: path });
          } catch {
            console.warn('[ApiClient] onApiError callback threw');
          }
        }
        throw timeoutError;
      }

      const networkError = new ApiRequestError({
        code: 0,
        severity: 'error',
        message: err instanceof Error ? err.message : 'Network error',
        status: 0,
        requestId: 'network-error',
      });
      if (this.config.onApiError) {
        try {
          this.config.onApiError(networkError, { method, url: path });
        } catch {
          console.warn('[ApiClient] onApiError callback threw');
        }
      }
      throw networkError;
    }
  }

  private buildUrl(
    path: string,
    params?: Record<string, string | number | undefined>,
  ): string {
    const base = this.config.baseUrl.replace(/\/$/, '');
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    let url = `${base}${cleanPath}`;

    if (params) {
      const searchParams = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null) {
          searchParams.append(key, String(value));
        }
      }
      const qs = searchParams.toString();
      if (qs) {
        url += `?${qs}`;
      }
    }

    return url;
  }
}

/** 平台 UI 使用的默认单例实例（pluginId = null） */
export const apiClient = new ApiClient();

// ============================================================================
// 19-source-health-monitor: 诊断子系统专用客户端
// ============================================================================
//
// 诊断端点路径为 `/api/diagnostics/*`（不带 /v1，与 logsApi 同 `/api` 命名空间）。
// 单独创建 ApiClient 实例（baseUrl = `/api`），复用 ApiClient 的：
// - 错误处理（统一抛 ApiRequestError）
// - 超时控制
// - 诊断反馈回调（onApiError）
// - X-Plugin-ID 头注入
//
// 关键：本次实施将 18-diagnostic 既有 `/api/diagnostic/*` 路径改为复数
// `/api/diagnostics/*`，前端统一走新路径，旧路径由后端 301 重定向（M1 兼容）。
//
// 5 个方法（与 contracts/api-contracts.md §2.1-2.5 严格对齐）：
// - getConnectivity      GET    /api/diagnostics/connectivity
// - listIssues           GET    /api/diagnostics/issues
// - clearResolvedIssues  DELETE /api/diagnostics/issues?resolved=true
// - deleteOneIssue       DELETE /api/diagnostics/issues/{id}
// - exportBundle         GET    /api/diagnostics/export

// LogSource 复用 12 既有导入（与日志子系统共享 10 source 联合类型）

/** 单 source 联通结果（后端 DTO 镜像） */
export interface SourceReadiness {
  status: 'healthy' | 'unhealthy';
  ready_ms?: number;
  error?: string;
}

/** 联通响应 DTO（与 contracts/domain-models.md §3.2 字面一致） */
export interface ConnectivityResponse {
  checked_at: string;
  sources: Record<LogSource, SourceReadiness>;
}

/** 诊断问题（18 既有 DDL，本 change 消费） */
export interface DiagnosticIssue {
  id: string;
  level: 'info' | 'warning' | 'error';
  source: 'api' | 'react' | 'scanner' | 'plugin' | 'manual' | 'unhandledrejection';
  code?: number | null;
  description: string;
  context_json?: Record<string, unknown> | null;
  resolved: boolean;
  created_at: string;
  resolved_at?: string | null;
}

const DIAGNOSTICS_BASE_URL =
  typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.host}/api`
    : 'http://127.0.0.1:18080/api';

// ponytail: 诊断子系统独立 baseUrl（与 logsApi 同 /api 命名空间）| 触发条件: 后端端口或路径前缀变化 | 添加日期: 2026-07-11
export const diagnosticsApiClient = new ApiClient({
  baseUrl: DIAGNOSTICS_BASE_URL,
  timeout: 10000,
});

/** GET /api/diagnostics/connectivity — 启动联通测试（10 source readiness）
 *  19 修复 (2026-07-11): 后端 connectivity 端点直接返回 {checked_at, sources}，
 *  不走 ApiResponse<T> 包装（与 issues/export 不一致，是历史遗留）。
 *  这里改用 raw fetch 直接解析，避免 ApiClient 强校验 success/data 包装失败。
 */
async function getConnectivity(): Promise<ConnectivityResponse> {
  const base = (
    diagnosticsApiClient as unknown as { config: { baseUrl: string } }
  ).config.baseUrl.replace(/\/$/, '');
  const url = `${base}/diagnostics/connectivity`;
  const res = await fetch(url, { method: 'GET' });
  if (!res.ok) {
    throw new Error(`联通检测失败: HTTP ${res.status}`);
  }
  return (await res.json()) as ConnectivityResponse;
}

/** GET /api/diagnostics/issues — 列出诊断问题 */
async function listIssues(): Promise<DiagnosticIssue[]> {
  const res = await diagnosticsApiClient.get<DiagnosticIssue[]>('/diagnostics/issues');
  if (!res.success || !res.data) {
    throw new Error(res.error?.message ?? '获取诊断问题失败');
  }
  return res.data;
}

/** DELETE /api/diagnostics/issues?resolved=true — 批量清除已解决 */
async function clearResolvedIssues(): Promise<void> {
  // 备注：ApiClient.delete 仅接收 path，query 串需手动拼接（与 logsApi.export 同模式）
  const base = (
    diagnosticsApiClient as unknown as { config: { baseUrl: string } }
  ).config.baseUrl.replace(/\/$/, '');
  const url = `${base}/diagnostics/issues?resolved=true`;
  const res = await fetch(url, { method: 'DELETE' });
  if (!res.ok) {
    throw new Error(`清除已解决诊断问题失败: HTTP ${res.status}`);
  }
}

/** DELETE /api/diagnostics/issues/{id} — 删除单条问题 */
async function deleteOneIssue(id: string): Promise<void> {
  const res = await diagnosticsApiClient.delete<void>(
    `/diagnostics/issues/${encodeURIComponent(id)}`,
  );
  if (!res.success) {
    throw new Error(res.error?.message ?? '删除诊断问题失败');
  }
}

/** GET /api/diagnostics/export — 导出诊断包（返回原始 Response 让调用方决定如何消费） */
async function exportBundle(): Promise<Response> {
  const url =
    (diagnosticsApiClient as unknown as { config: { baseUrl: string } }).config.baseUrl.replace(
      /\/$/,
      '',
    ) + '/diagnostics/export';
  return fetch(url, { method: 'GET' });
}

export const diagnosticsApi = {
  getConnectivity,
  listIssues,
  clearResolvedIssues,
  deleteOneIssue,
  exportBundle,
};

// ============================================================================
// 12-bottom-panel-logs: 日志子系统专用客户端
// ============================================================================
//
// 日志端点路径为 `/api/logs`（不挂在 `/api/v1/` 下，与主 API 命名空间隔离）
// 单独创建 ApiClient 实例（baseUrl = `/api`），与 11-bottom-panel-shared 协调
// change 的「TabDataSource<T> 抽象」对齐，避免污染主 ApiClient 路由前缀。
//
// 复用 ApiClient 的：
// - 错误处理（统一抛 ApiRequestError）
// - 超时控制
// - 诊断反馈回调（onApiError）
// - X-Plugin-ID 头注入
//
// 不复用：
// - baseUrl（主 client = `/api/v1`，logs client = `/api`）

import type {
  DeleteLogsResponse,
  GetLogsParams,
  LogEntry,
  LogLevel,
  LogSource,
  LogsListResponse,
} from '@/components/bottom-panel/logs/types';

const LOGS_BASE_URL =
  typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.host}/api`
    : 'http://127.0.0.1:18080/api';

// ponytail: 日志子系统独立 baseUrl | 触发条件: 后端端口或路径前缀变化 | 添加日期: 2026-07-10
export const logsApiClient = new ApiClient({
  baseUrl: LOGS_BASE_URL,
  timeout: 30000,
});

/** 将 LogSource[] 序列化为 ?source=axum,scanner 格式 */
function serializeSources(sources: LogSource[] | undefined): string | undefined {
  if (!sources || sources.length === 0) return undefined;
  return sources.join(',');
}

function buildLogsQuery(params?: GetLogsParams): Record<string, string | number | undefined> {
  if (!params) return {};
  return {
    level: params.level,
    source: serializeSources(params.source),
    from: params.from,
    to: params.to,
    limit: params.limit,
  };
}

/** GET /api/logs — 历史日志查询 */
async function getLogs(
  params?: GetLogsParams,
): Promise<LogsListResponse> {
  const res = await logsApiClient.get<LogsListResponse>('/logs', buildLogsQuery(params));
  if (!res.success || !res.data) {
    throw new Error(res.error?.message ?? '获取日志失败');
  }
  return res.data;
}

/** GET /api/logs 便捷方法：仅返回 data 数组（与 useLogStream.fetch 对齐） */
async function getLogsList(params?: GetLogsParams): Promise<LogEntry[]> {
  const res = await getLogs(params);
  return res.data;
}

/** DELETE /api/logs — 清空 ring buffer */
async function deleteLogs(): Promise<DeleteLogsResponse> {
  const res = await logsApiClient.delete<DeleteLogsResponse>('/logs');
  if (!res.success || !res.data) {
    throw new Error(res.error?.message ?? '清空日志失败');
  }
  return res.data;
}

/**
 * GET /api/logs/export — 导出日志（JSON / Text）
 *
 * 不走 fetchJson（不走 ApiResponse 解析），返回原始 Response 让调用方决定如何消费
 * （下载文件 / 复制文本 / 流式读取）。
 */
async function exportLogs(
  format: 'json' | 'text',
  params?: GetLogsParams,
): Promise<Response> {
  const query = buildLogsQuery(params);
  // 强制覆盖 format
  const finalQuery: Record<string, string | number | undefined> = { ...query, format };
  const url = (logsApiClient as unknown as {
    config: { baseUrl: string };
  }).config.baseUrl.replace(/\/$/, '') + '/logs/export';
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(finalQuery)) {
    if (v !== undefined && v !== null) search.append(k, String(v));
  }
  const fullUrl = search.toString() ? `${url}?${search.toString()}` : url;
  return fetch(fullUrl, { method: 'GET' });
}

/** SSE 流 URL（直接给 EventSource 用） */
function streamLogsUrl(): string {
  const base = (logsApiClient as unknown as { config: { baseUrl: string } }).config.baseUrl.replace(/\/$/, '');
  return `${base}/logs/stream`;
}

export const logsApi = {
  get: getLogsList,
  /** 完整响应（带 buffer_size / buffer_capacity） */
  getWithMeta: getLogs,
  delete: deleteLogs,
  export: exportLogs,
  streamUrl: streamLogsUrl,
  /** 客户端 only: 工具方法，避免循环引用 */
  serializeSources,
  /** 类型导出，方便外部使用 */
  types: {} as { level: LogLevel; source: LogSource },
};
