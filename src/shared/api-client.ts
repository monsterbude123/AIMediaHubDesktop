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
const DEFAULT_CONFIG: ApiClientConfig = {
  baseUrl: 'http://127.0.0.1:18080/api/v1',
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

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout);

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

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
      clearTimeout(timeoutId);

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
