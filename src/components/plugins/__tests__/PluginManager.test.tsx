/**
 * 契约测试: PluginManager 组件
 *
 * 对应 frontend-contracts.md §7.2 + contract-test-skeleton.md §5.5
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Mock pluginStore
const defaultPluginState = {
  plugins: [
    {
      id: 'test-plugin',
      name: 'Test Plugin',
      version: '1.0.0',
      enabled: true,
      status: 'enabled' as const,
      description: 'A test plugin',
      permissions: ['assets:read'] as string[],
      tag_dimensions: [] as Array<{ key: string; name: string; preset_values: string[] }>,
      ui_contributions: {
        sidebar_menu: { label: 'Test', icon: 'box', order: 10 },
      },
      installed_at: '2026-01-01T00:00:00',
      updated_at: '2026-01-01T00:00:00',
    },
  ],
  loading: false,
  error: null,
  setPlugins: vi.fn(),
  updatePlugin: vi.fn(),
  setLoading: vi.fn(),
  setError: vi.fn(),
  getPluginById: vi.fn(),
};

vi.mock('@/shared/stores/pluginStore', () => ({
  usePluginStore: vi.fn(() => defaultPluginState),
  selectEnabledPlugins: () => [],
  selectSidebarMenuItems: () => [],
}));

// Mock api-client
vi.mock('@/shared/api-client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

import PluginManager from '../PluginManager';
import { usePluginStore } from '@/shared/stores/pluginStore';

function renderPluginManager() {
  return render(
    <MemoryRouter>
      <PluginManager />
    </MemoryRouter>,
  );
}

describe('PluginManager — Contract Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('渲染插件列表表格', () => {
    renderPluginManager();

    // 至少渲染了组件（不会崩溃）
    expect(screen.getByText('插件管理')).toBeInTheDocument();
  });

  it('无插件时显示空态占位', () => {
    // 重写 mock 返回空插件列表
    vi.mocked(usePluginStore).mockReturnValue({
      plugins: [],
      loading: false,
      error: null,
      setPlugins: vi.fn(),
      updatePlugin: vi.fn(),
      setLoading: vi.fn(),
      setError: vi.fn(),
      getPluginById: vi.fn(),
    });

    renderPluginManager();

    // 验证空态存在
    expect(screen.getByText('暂无插件')).toBeInTheDocument();
  });
});
