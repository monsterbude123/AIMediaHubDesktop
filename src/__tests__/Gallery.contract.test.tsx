/**
 * Gallery.contract.test.tsx — C5 Gallery 契约测试
 *
 * 覆盖: BDD S1 (网格视图), S2 (列表视图), S3 (空状态), S4 (加载), S5 (错误)
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { EmptyState } from '@/components/assets/EmptyState';
import { LoadingSkeleton } from '@/components/assets/LoadingSkeleton';
import { ErrorState } from '@/components/assets/ErrorState';
import { AssetCard } from '@/components/assets/AssetCard';
import { AssetGrid } from '@/components/assets/AssetGrid';
import { AssetToolbar } from '@/components/assets/AssetToolbar';
import { SearchBar } from '@/components/assets/SearchBar';
import { FilterBar } from '@/components/assets/FilterBar';
import { SortSelector } from '@/components/assets/SortSelector';
import type { AssetSummary } from '@/shared/types/asset';

// ── Helpers ──

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>{children}</MemoryRouter>
      </QueryClientProvider>
    );
  };
}

function makeAsset(overrides: Partial<AssetSummary> = {}): AssetSummary {
  return {
    id: 1,
    file_name: 'test.png',
    file_path: '/test/test.png',
    file_type: 'image',
    is_favorite: false,
    ...overrides,
  };
}

// ── Tests ──

describe('EmptyState', () => {
  it('默认渲染空状态提示', () => {
    render(<EmptyState />);
    expect(screen.getByText('还没有资产')).toBeInTheDocument();
    expect(screen.getByText('请先添加存储目录并开始扫描')).toBeInTheDocument();
  });

  it('显示操作按钮当 onAction 提供', () => {
    const onAction = vi.fn();
    render(<EmptyState onAction={onAction} />);
    expect(screen.getByText('添加资产目录')).toBeInTheDocument();
  });

  it('支持自定义消息', () => {
    render(<EmptyState message="自定义空状态" description="自定义描述" />);
    expect(screen.getByText('自定义空状态')).toBeInTheDocument();
    expect(screen.getByText('自定义描述')).toBeInTheDocument();
  });
});

describe('LoadingSkeleton', () => {
  it('渲染 12 个骨架卡片', () => {
    const { container } = render(<LoadingSkeleton />);
    // 12 个 card wrapper
    const cards = container.querySelectorAll('.grid > div');
    expect(cards.length).toBe(12);
  });

  it('支持自定义数量', () => {
    const { container } = render(<LoadingSkeleton count={4} />);
    const cards = container.querySelectorAll('.grid > div');
    expect(cards.length).toBe(4);
  });
});

describe('ErrorState', () => {
  it('默认渲染错误状态', () => {
    render(<ErrorState />);
    expect(screen.getByText('加载失败')).toBeInTheDocument();
    expect(screen.getByText('无法连接到服务器，请检查后端是否已启动')).toBeInTheDocument();
  });

  it('显示重试按钮当 onRetry 提供', () => {
    const onRetry = vi.fn();
    render(<ErrorState onRetry={onRetry} />);
    expect(screen.getByText('重试')).toBeInTheDocument();
  });

  it('支持错误详情展开', () => {
    render(<ErrorState errorDetail="Connection refused" />);
    expect(screen.getByText('错误详情')).toBeInTheDocument();
  });
});

describe('AssetCard (grid)', () => {
  it('渲染文件名和类型 badge', () => {
    const Wrapper = createWrapper();
    render(
      <AssetCard asset={makeAsset()} viewMode="grid" />,
      { wrapper: Wrapper },
    );
    expect(screen.getByText('test.png')).toBeInTheDocument();
    expect(screen.getByText('image')).toBeInTheDocument();
  });

  it('收藏星标空心（未收藏）', () => {
    const Wrapper = createWrapper();
    const { container } = render(
      <AssetCard asset={makeAsset({ is_favorite: false })} viewMode="grid" />,
      { wrapper: Wrapper },
    );
    const star = container.querySelector('.lucide-star');
    expect(star).toBeTruthy();
    // 空心星标不应有 fill
    expect(star?.classList.contains('fill-yellow-500')).toBe(false);
  });

  it('收藏星标实心（已收藏）', () => {
    const Wrapper = createWrapper();
    const { container } = render(
      <AssetCard asset={makeAsset({ is_favorite: true })} viewMode="grid" />,
      { wrapper: Wrapper },
    );
    const star = container.querySelector('.lucide-star');
    expect(star?.classList.contains('fill-yellow-500')).toBe(true);
  });

  it('多选模式显示复选框', () => {
    const Wrapper = createWrapper();
    const { container } = render(
      <AssetCard asset={makeAsset()} viewMode="grid" showCheckbox />,
      { wrapper: Wrapper },
    );
    const checkbox = container.querySelector('[role="checkbox"]');
    expect(checkbox).toBeTruthy();
  });

  it('选中状态高亮', () => {
    const Wrapper = createWrapper();
    const { container } = render(
      <AssetCard asset={makeAsset()} viewMode="grid" isSelected />,
      { wrapper: Wrapper },
    );
    const card = container.firstElementChild;
    expect(card?.classList.contains('ring-2')).toBe(true);
  });
});

describe('AssetCard (list)', () => {
  it('列表视图渲染行', () => {
    const Wrapper = createWrapper();
    const { container } = render(
      <table><tbody>
        <AssetCard asset={makeAsset()} viewMode="list" />
      </tbody></table>,
      { wrapper: Wrapper },
    );
    const tr = container.querySelector('tr');
    expect(tr).toBeTruthy();
  });
});

describe('AssetGrid', () => {
  it('渲染多个资产卡片', () => {
    const Wrapper = createWrapper();
    const assets = [
      makeAsset({ id: 1, file_name: 'a.png' }),
      makeAsset({ id: 2, file_name: 'b.png' }),
      makeAsset({ id: 3, file_name: 'c.png' }),
    ];
    render(
      <AssetGrid assets={assets} onCardClick={vi.fn()} onFavorite={vi.fn()} />,
      { wrapper: Wrapper },
    );
    expect(screen.getByText('a.png')).toBeInTheDocument();
    expect(screen.getByText('b.png')).toBeInTheDocument();
    expect(screen.getByText('c.png')).toBeInTheDocument();
  });
});

describe('AssetToolbar', () => {
  it('渲染视图切换按钮', () => {
    render(
      <AssetToolbar viewMode="grid" onViewModeChange={vi.fn()} />,
    );
    // 2 视图切换 + 6 FilterPills + 2 右侧操作按钮 = 10
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBe(10);
  });
});

describe('SearchBar', () => {
  it('渲染搜索输入框', () => {
    render(<SearchBar value="" onChange={vi.fn()} />);
    expect(screen.getByPlaceholderText('搜索资产...')).toBeInTheDocument();
  });
});

describe('FilterBar', () => {
  it('渲染类型筛选按钮', () => {
    render(
      <FilterBar
        fileTypes={[]}
        favoriteOnly={false}
        onToggleFileType={vi.fn()}
        onToggleFavoriteOnly={vi.fn()}
      />,
    );
    expect(screen.getByText('image')).toBeInTheDocument();
    expect(screen.getByText('video')).toBeInTheDocument();
    expect(screen.getByText('仅收藏')).toBeInTheDocument();
  });
});

describe('SortSelector', () => {
  it('渲染排序下拉', () => {
    render(<SortSelector sortBy="date" sortOrder="desc" onChange={vi.fn()} />);
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('date-desc');
  });
});
