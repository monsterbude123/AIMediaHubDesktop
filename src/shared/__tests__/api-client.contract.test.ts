/**
 * 契约测试: ApiClient
 *
 * 对应 frontend-contracts.md §2 + contract-test-skeleton.md §3.2
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ApiClient } from '../api-client';
import { ApiRequestError } from '../types/common';

describe('ApiClient — Contract Tests', () => {
  let client: ApiClient;
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);
    client = new ApiClient({ baseUrl: 'http://127.0.0.1:18080/api/v1' });
  });

  function mockResponse(body: unknown, status = 200) {
    mockFetch.mockResolvedValueOnce({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
      headers: new Headers(),
    });
  }

  function mockNetworkError() {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  }

  // === GET ===

  it('GET /health 返回 ApiResponse', async () => {
    mockResponse({
      success: true,
      data: { status: 'ok', version: '3.0.0-alpha', db_connected: true },
      request_id: 'test-uuid',
    });

    const res = await client.get<{ status: string }>('/health');
    expect(res.success).toBe(true);
    expect(res.data?.status).toBe('ok');
    expect(res.request_id).toBe('test-uuid');
  });

  it('GET /plugins 返回 PluginInfo[]', async () => {
    mockResponse({
      success: true,
      data: [{ id: 'test', name: 'Test', version: '1.0.0' }],
      page: 1,
      page_size: 20,
      total: 1,
      request_id: 'uuid-1',
    });

    const res = await client.get<unknown[]>('/plugins');
    expect(res.success).toBe(true);
    expect(Array.isArray(res.data)).toBe(true);
    expect(res.page).toBe(1);
    expect(res.total).toBe(1);
  });

  it('GET 附加 query params', async () => {
    mockResponse({ success: true, data: [], request_id: 'uuid-2' });

    await client.get('/plugins', { page: '2', status: 'enabled' });

    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain('page=2');
    expect(url).toContain('status=enabled');
  });

  // === POST ===

  it('POST /plugins/:id/toggle 发送 JSON body', async () => {
    mockResponse({
      success: true,
      data: { id: 'demo', enabled: true, status: 'enabled' },
      request_id: 'uuid-3',
    });

    const res = await client.post<{ enabled: boolean }>('/plugins/demo/toggle', { enabled: true });
    expect(res.success).toBe(true);
    expect(res.data?.enabled).toBe(true);

    // 验证 fetch 被调用时 Content-Type 和 body 正确
    const init = mockFetch.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(init.headers).toBeDefined();
    const body = JSON.parse(init.body as string);
    expect(body.enabled).toBe(true);
  });

  // === 错误处理 ===

  it('HTTP 404 → 抛出 ApiRequestError', async () => {
    mockResponse(
      {
        success: false,
        error: { code: 501001, severity: 'error', message: 'Plugin not found' },
        request_id: 'err-uuid',
      },
      404,
    );

    await expect(client.get('/plugins/nonexistent')).rejects.toThrow(ApiRequestError);
  });

  it('网络错误 → 抛出 ApiRequestError', async () => {
    mockNetworkError();

    await expect(client.get('/health')).rejects.toThrow(ApiRequestError);
  });

  it('超时 → 抛出 ApiRequestError', async () => {
    const shortClient = new ApiClient({
      baseUrl: 'http://127.0.0.1:18080/api/v1',
      timeout: 1,
    });

    // mock fetch 监听 AbortSignal，abort 时 reject
    mockFetch.mockImplementationOnce(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          if (init?.signal) {
            init.signal.addEventListener('abort', () => {
              reject(new DOMException('The operation was aborted.', 'AbortError'));
            });
          }
        }),
    );

    await expect(shortClient.get('/health')).rejects.toThrow(ApiRequestError);
  });

  // === X-Plugin-ID ===

  it('设置 pluginContext 后请求自动附加 X-Plugin-ID header', async () => {
    mockResponse({ success: true, data: {}, request_id: 'uuid-4' });
    client.setPluginContext('test-plugin');

    await client.get('/health');

    const init = mockFetch.mock.calls[0][1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers['X-Plugin-ID']).toBe('test-plugin');
  });

  it('清除 pluginContext 后不附加 X-Plugin-ID header', async () => {
    mockResponse({ success: true, data: {}, request_id: 'uuid-5' });
    client.setPluginContext(null);

    await client.get('/health');

    const init = mockFetch.mock.calls[0][1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers['X-Plugin-ID']).toBeUndefined();
  });

  // === request_id ===

  it('ApiRequestError 包含 request_id', async () => {
    mockResponse(
      {
        success: false,
        error: { code: 500, severity: 'critical', message: 'Server error' },
        request_id: 'critical-uuid',
      },
      500,
    );

    try {
      await client.get('/health');
      expect.fail('Should have thrown');
    } catch (e) {
      const err = e as ApiRequestError;
      expect(err.requestId).toBe('critical-uuid');
      expect(err.code).toBe(500);
    }
  });

  // === onApiError (T4) ===

  it('onApiError 在 HTTP 错误时被调用', async () => {
    const onApiError = vi.fn();
    const injectedClient = new ApiClient({
      baseUrl: 'http://127.0.0.1:18080/api/v1',
      onApiError,
    });

    mockResponse(
      {
        success: false,
        error: { code: 503, severity: 'error', message: 'Service Unavailable' },
        request_id: 'uuid-err',
      },
      503,
    );

    await expect(injectedClient.get('/health')).rejects.toThrow(ApiRequestError);
    expect(onApiError).toHaveBeenCalledTimes(1);
    expect(onApiError).toHaveBeenCalledWith(
      expect.any(ApiRequestError),
      { method: 'GET', url: '/health' },
    );
  });

  it('onApiError 未注入时不影响现有行为', async () => {
    // 默认 client 没有 onApiError
    mockResponse(
      {
        success: false,
        error: { code: 500, severity: 'error', message: 'Server error' },
        request_id: 'uuid-err',
      },
      500,
    );

    await expect(client.get('/health')).rejects.toThrow(ApiRequestError);
    // 不应崩溃
  });

  it('onApiError 回调抛异常不阻断错误传播', async () => {
    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onApiError = vi.fn().mockImplementation(() => {
      throw new Error('callback crash');
    });
    const injectedClient = new ApiClient({
      baseUrl: 'http://127.0.0.1:18080/api/v1',
      onApiError,
    });

    mockResponse(
      {
        success: false,
        error: { code: 500, severity: 'error', message: 'Server error' },
        request_id: 'uuid-err',
      },
      500,
    );

    // 应该仍然抛出 ApiRequestError
    await expect(injectedClient.get('/health')).rejects.toThrow(ApiRequestError);
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('onApiError 在网络错误时被调用', async () => {
    const onApiError = vi.fn();
    const injectedClient = new ApiClient({
      baseUrl: 'http://127.0.0.1:18080/api/v1',
      onApiError,
    });

    mockNetworkError();

    await expect(injectedClient.get('/health')).rejects.toThrow(ApiRequestError);
    expect(onApiError).toHaveBeenCalledTimes(1);
    expect(onApiError).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: 'network-error' }),
      { method: 'GET', url: '/health' },
    );
  });

  it('onApiError 在超时时被调用', async () => {
    const onApiError = vi.fn();
    const injectedClient = new ApiClient({
      baseUrl: 'http://127.0.0.1:18080/api/v1',
      timeout: 1,
      onApiError,
    });

    mockFetch.mockImplementationOnce(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          if (init?.signal) {
            init.signal.addEventListener('abort', () => {
              reject(new DOMException('The operation was aborted.', 'AbortError'));
            });
          }
        }),
    );

    await expect(injectedClient.get('/health')).rejects.toThrow(ApiRequestError);
    expect(onApiError).toHaveBeenCalledTimes(1);
    expect(onApiError).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: 'timeout' }),
      { method: 'GET', url: '/health' },
    );
  });
});
