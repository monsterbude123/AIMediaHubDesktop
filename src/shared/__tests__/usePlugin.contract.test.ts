/**
 * 契约测试: usePlugin Hook
 *
 * 对应 frontend-contracts.md §5.2 + contract-test-skeleton.md §5.4
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

// Mock api-client
vi.mock('../api-client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

// Mock pluginStore
const mockUpdatePlugin = vi.fn();
const mockStoreState = {
  plugins: [
    {
      id: 'enabled-plugin',
      name: 'Enabled',
      version: '1.0.0',
      enabled: true,
      status: 'enabled' as const,
      permissions: [] as string[],
      tag_dimensions: [] as Array<{ key: string; name: string; preset_values: string[] }>,
      installed_at: '2026-01-01',
      updated_at: '2026-01-01',
    },
  ],
  loading: false,
  error: null,
  setPlugins: vi.fn(),
  updatePlugin: mockUpdatePlugin,
  setLoading: vi.fn(),
  setError: vi.fn(),
  getPluginById: vi.fn(),
};

vi.mock('../stores/pluginStore', () => ({
  usePluginStore: (selector?: (state: unknown) => unknown) => {
    if (typeof selector === 'function') {
      return selector(mockStoreState);
    }
    return mockStoreState;
  },
  selectEnabledPlugins: (state: typeof mockStoreState) =>
    state.plugins.filter((p) => p.enabled && p.status === 'enabled'),
}));

import { apiClient } from '../api-client';
import { usePlugin } from '../hooks/usePlugin';

describe('usePlugin — Contract Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('传入 pluginId 后 fetch 插件详情', async () => {
    const mockGet = vi.mocked(apiClient.get);
    mockGet.mockResolvedValueOnce({
      success: true,
      data: {
        id: 'demo-plugin',
        name: 'Demo Plugin',
        version: '1.0.0',
        enabled: true,
        status: 'enabled',
        description: 'A demo',
        permissions: ['assets:read'],
        tag_dimensions: [],
        installed_at: '2026-01-01',
        updated_at: '2026-01-01',
        manifest_json: { id: 'demo-plugin', name: 'Demo Plugin', version: '1.0.0' },
        data_dir: '/tmp/demo',
      },
      request_id: 'uuid-1',
    });

    const { result } = renderHook(() => usePlugin('demo-plugin'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.plugin?.id).toBe('demo-plugin');
    expect(result.current.plugin?.manifest_json).toBeDefined();
    expect(result.current.error).toBeNull();
  });

  it('toggle(enabled) 调用 POST /plugins/:id/toggle', async () => {
    const mockGet = vi.mocked(apiClient.get);
    const mockPost = vi.mocked(apiClient.post);

    mockGet.mockResolvedValueOnce({
      success: true,
      data: {
        id: 'demo-plugin',
        name: 'Demo',
        version: '1.0.0',
        enabled: true,
        status: 'enabled',
        permissions: [],
        tag_dimensions: [],
        installed_at: '2026-01-01',
        updated_at: '2026-01-01',
        manifest_json: {},
      },
      request_id: 'uuid-1',
    });

    mockPost.mockResolvedValueOnce({
      success: true,
      data: {
        id: 'demo-plugin',
        name: 'Demo',
        version: '1.0.0',
        enabled: false,
        status: 'disabled',
        permissions: [],
        tag_dimensions: [],
        installed_at: '2026-01-01',
        updated_at: '2026-01-02',
      },
      request_id: 'uuid-2',
    });

    const { result } = renderHook(() => usePlugin('demo-plugin'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await result.current.toggle(false);

    expect(mockPost).toHaveBeenCalledWith('/plugins/demo-plugin/toggle', { enabled: false });
    expect(mockUpdatePlugin).toHaveBeenCalled();
  });

  it('pluginId 为 undefined 时不发起请求', () => {
    const mockGet = vi.mocked(apiClient.get);

    const { result } = renderHook(() => usePlugin());

    expect(result.current.plugin).toBeNull();
    expect(result.current.loading).toBe(false);
    expect(mockGet).not.toHaveBeenCalled();
  });
});
