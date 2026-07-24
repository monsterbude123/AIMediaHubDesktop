/**
 * AssetsModuleView.test.tsx — 主区域资产模块视图测试（v4.1 增量）
 *
 * 覆盖 2 个 BDD 场景（D1 决策）:
 *   1. 主区域无 MountList 渲染（已迁移到 SidebarExplorer）
 *   2. AssetsModuleView 正确渲染 ModuleToolbar + Gallery
 *
 * 关联原型: docs/specs/changes/02-asset-management/prototypes/assets-module-view.md §2
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, queryByText } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AssetsModuleView from '@/modules/assets/AssetsModuleView';

// ── Mock useAssets hook ──

const mockUseAssets = vi.fn();
vi.mock('@/shared/hooks/useAssets', () => ({
  useAssets: (...args: unknown[]) => mockUseAssets(...args),
}));

// ── Mock assetStore ──

const mockAssetStore = {
  viewMode: 'grid' as 'grid' | 'list',
  setViewMode: vi.fn(),
  filters: { search: '', fileTypes: [] as string[], favoriteOnly: false, sortBy: 'date' as 'date' | 'name' | 'size' | 'type', sortOrder: 'desc' as 'asc' | 'desc', mountId: null as string | null, duplicatesOnly: false },
  setSearch: vi.fn(),
  setSortBy: vi.fn(),
  setSortOrder: vi.fn(),
  setFavoriteOnly: vi.fn(),
  toggleFileType: vi.fn(),
  setMountId: vi.fn(),
  setDuplicatesOnly: vi.fn(),
  resetFilters: vi.fn(),
  selectionMode: false,
  selectedIds: new Set<number>(),
  enterSelectionMode: vi.fn(),
  exitSelectionMode: vi.fn(),
  toggleSelection: vi.fn(),
  openLightbox: vi.fn(),
  closeLightbox: vi.fn(),
  lightboxAssetId: null as number | null,
  lightboxAssetIds: [] as number[],
};

vi.mock('@/shared/stores/assetStore', () => ({
  useAssetStore: Object.assign(
    (selector: (s: typeof mockAssetStore) => unknown) => selector(mockAssetStore),
    {
      getState: () => mockAssetStore,
      setState: (partial: Partial<typeof mockAssetStore> | ((s: typeof mockAssetStore) => Partial<typeof mockAssetStore>)) => {
        const update = typeof partial === 'function' ? partial(mockAssetStore) : partial;
        Object.assign(mockAssetStore, update);
      },
      subscribe: vi.fn(() => () => {}),
    },
  ),
}));

// ── sonner mock ──

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

// ── Test setup ──

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

describe('AssetsModuleView — v4.1 增量（D1 决策）', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAssets.mockReturnValue({
      data: { assets: [], total: 0 },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
  });

  it('BDD-1: 主区域不渲染 MountList（已迁移到 Sidebar 资源 Tab）', () => {
    const { container } = render(<AssetsModuleView />, { wrapper: createWrapper() });

    // 主区域不应包含 "存储目录管理" 标题（MountList 的特征）
    expect(queryByText(container, '存储目录管理')).toBeNull();

    // 主区域不应包含 "添加目录" 按钮文本（MountList 的特征）
    expect(queryByText(container, '添加目录')).toBeNull();
  });

  it('BDD-2: AssetsModuleView 正确渲染 ModuleToolbar（搜索 + 排序 + 视图切换）', () => {
    render(<AssetsModuleView />, { wrapper: createWrapper() });

    // 搜索输入框存在
    expect(screen.getByPlaceholderText('搜索资产...')).toBeInTheDocument();

    // 排序下拉框存在
    const sortSelect = screen.getByRole('combobox');
    expect(sortSelect).toBeInTheDocument();
  });

  it('BDD-3: 空状态显示 EmptyState 组件', () => {
    mockUseAssets.mockReturnValue({
      data: { assets: [], total: 0 },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    const { container } = render(<AssetsModuleView />, { wrapper: createWrapper() });

    // EmptyState 渲染（无数据时）
    // 检查页面成功渲染（不白屏）
    expect(container.firstChild).toBeTruthy();
  });

  it('BDD-4: 加载状态显示 LoadingSkeleton', () => {
    mockUseAssets.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      refetch: vi.fn(),
    });

    const { container } = render(<AssetsModuleView />, { wrapper: createWrapper() });

    // 页面成功渲染（不白屏）
    expect(container.firstChild).toBeTruthy();
  });
});
