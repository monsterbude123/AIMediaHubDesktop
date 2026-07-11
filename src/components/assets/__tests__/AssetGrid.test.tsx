/**
 * AssetGrid.test.tsx — v4.1 增量 (T4.3) 响应式断点测试
 *
 * 覆盖 BDD 场景:
 *   - S1: 桌面断点 (desktop) — 5/4/3/2 列阶梯 (sm:3 md:4 lg:5 xl:5)
 *   - S2: 平板断点 (tablet) — 3 列 (sm:3)
 *   - S3: 移动断点 (mobile) — 2 列
 *   - S4: useResponsive hook 集成 (消费 useLayoutStore 断点)
 *
 * 配合 design.md §3 D4 决策 + responsive-breakpoints.md §2-4 + assets-module-view.md §3.4
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { AssetGrid } from '@/components/assets/AssetGrid';
import type { AssetSummary } from '@/shared/types/asset';
import { useLayoutStore } from '@/shared/stores/layoutStore';

// mock useResponsive 防止其副作用 (setResponsive) 覆盖测试预设的断点状态
vi.mock('@/shared/hooks/useResponsive', () => ({
  useResponsive: vi.fn(),
}));

function makeAsset(overrides: Partial<AssetSummary> = {}): AssetSummary {
  return {
    id: 1,
    file_name: 'a.png',
    file_path: '/a.png',
    file_type: 'image',
    is_favorite: false,
    ...overrides,
  };
}

describe('AssetGrid (v4.1 增量 D4/D7)', () => {
  beforeEach(() => {
    // 重置 layoutStore 断点状态 (避免测试间污染)
    useLayoutStore.setState({ isMobile: false, isTablet: false });
  });

  describe('S1: 桌面断点 (desktop) — 4/5 列阶梯（D4 修复后）', () => {
    it('desktop 断点时网格根容器含 md:grid-cols-4 + xl:grid-cols-5 + sm:grid-cols-3 + grid-cols-2（无 lg:grid-cols-5）', () => {
      useLayoutStore.setState({ isMobile: false, isTablet: false });

      const assets = [makeAsset({ id: 1, file_name: 'a.png' })];
      const { container } = render(
        <AssetGrid assets={assets} onCardClick={vi.fn()} onFavorite={vi.fn()} />,
      );

      const grid = container.querySelector('[data-testid="asset-grid"]');
      expect(grid).toBeTruthy();
      const className = grid?.className || '';
      // 4 档断点齐全（D4 修复：移除 lg:grid-cols-5）
      expect(className).toContain('grid-cols-2');
      expect(className).toContain('sm:grid-cols-3');
      expect(className).toContain('md:grid-cols-4');
      expect(className).toContain('xl:grid-cols-5');
      // v4.1 D4 修复：移除 lg:grid-cols-5 (它会污染 1024-1279 区间)
      expect(className).not.toContain('lg:grid-cols-5');
      // v3 的 xl:grid-cols-6 已修正
      expect(className).not.toContain('xl:grid-cols-6');
    });

    it('desktop 断点时 data-breakpoint="desktop"', () => {
      useLayoutStore.setState({ isMobile: false, isTablet: false });

      const assets = [makeAsset({ id: 1 })];
      const { container } = render(
        <AssetGrid assets={assets} onCardClick={vi.fn()} onFavorite={vi.fn()} />,
      );

      const grid = container.querySelector('[data-testid="asset-grid"]');
      expect(grid?.getAttribute('data-breakpoint')).toBe('desktop');
    });
  });

  describe('S2: 平板断点 (tablet) — 3 列', () => {
    it('tablet 断点时网格根容器含 grid-cols-3 + 无 md:grid-cols-4', () => {
      useLayoutStore.setState({ isMobile: false, isTablet: true });

      const assets = [makeAsset({ id: 1 })];
      const { container } = render(
        <AssetGrid assets={assets} onCardClick={vi.fn()} onFavorite={vi.fn()} />,
      );

      const grid = container.querySelector('[data-testid="asset-grid"]');
      const className = grid?.className || '';
      // tablet 走 3 列路径 (sm:grid-cols-3)
      expect(className).toContain('grid-cols-3');
      // 不走 md:grid-cols-4 等桌面扩展
      expect(className).not.toContain('md:grid-cols-4');
      expect(className).not.toContain('lg:grid-cols-5');
    });

    it('tablet 断点时 data-breakpoint="tablet"', () => {
      useLayoutStore.setState({ isMobile: false, isTablet: true });

      const assets = [makeAsset({ id: 1 })];
      const { container } = render(
        <AssetGrid assets={assets} onCardClick={vi.fn()} onFavorite={vi.fn()} />,
      );

      const grid = container.querySelector('[data-testid="asset-grid"]');
      expect(grid?.getAttribute('data-breakpoint')).toBe('tablet');
    });
  });

  describe('S3: 移动断点 (mobile) — 2 列', () => {
    it('mobile 断点时网格根容器仅含 grid-cols-2', () => {
      useLayoutStore.setState({ isMobile: true, isTablet: false });

      const assets = [makeAsset({ id: 1 })];
      const { container } = render(
        <AssetGrid assets={assets} onCardClick={vi.fn()} onFavorite={vi.fn()} />,
      );

      const grid = container.querySelector('[data-testid="asset-grid"]');
      const className = grid?.className || '';
      // mobile 走 2 列路径
      expect(className).toContain('grid-cols-2');
      // 不走 sm:grid-cols-3 等扩展
      expect(className).not.toContain('sm:grid-cols-3');
      expect(className).not.toContain('md:grid-cols-4');
      expect(className).not.toContain('lg:grid-cols-5');
    });

    it('mobile 断点时 data-breakpoint="mobile"', () => {
      useLayoutStore.setState({ isMobile: true, isTablet: false });

      const assets = [makeAsset({ id: 1 })];
      const { container } = render(
        <AssetGrid assets={assets} onCardClick={vi.fn()} onFavorite={vi.fn()} />,
      );

      const grid = container.querySelector('[data-testid="asset-grid"]');
      expect(grid?.getAttribute('data-breakpoint')).toBe('mobile');
    });
  });

  describe('S4: useResponsive hook 集成 (D7)', () => {
    it('渲染时调用 useResponsive 激活响应式监听', async () => {
      useLayoutStore.setState({ isMobile: false, isTablet: false });
      const useResponsiveMock = await import('@/shared/hooks/useResponsive');

      render(<AssetGrid assets={[makeAsset()]} onCardClick={vi.fn()} onFavorite={vi.fn()} />);

      // 验证 useResponsive 被调用 (hook 已激活)
      expect(useResponsiveMock.useResponsive).toHaveBeenCalled();
    });

    it('消费 useLayoutStore 断点状态 (isMobile/isTablet)', () => {
      // 切换断点
      useLayoutStore.setState({ isMobile: true, isTablet: false });

      const assets = [makeAsset({ id: 1, file_name: 'mobile.png' })];
      const { container, rerender } = render(
        <AssetGrid assets={assets} onCardClick={vi.fn()} onFavorite={vi.fn()} />,
      );

      let grid = container.querySelector('[data-testid="asset-grid"]');
      expect(grid?.getAttribute('data-breakpoint')).toBe('mobile');

      // 切换到 desktop
      useLayoutStore.setState({ isMobile: false, isTablet: false });
      rerender(
        <AssetGrid assets={assets} onCardClick={vi.fn()} onFavorite={vi.fn()} />,
      );

      grid = container.querySelector('[data-testid="asset-grid"]');
      expect(grid?.getAttribute('data-breakpoint')).toBe('desktop');
    });
  });

  describe('S5: 网格渲染符合 aspect-ratio 1:1 (集成)', () => {
    it('AssetCard 网格项缩略图保持 1:1 比例 (aspect-square)', () => {
      useLayoutStore.setState({ isMobile: false, isTablet: false });

      const assets = [
        makeAsset({ id: 1, file_name: 'a.png' }),
        makeAsset({ id: 2, file_name: 'b.png' }),
      ];
      const { container } = render(
        <AssetGrid assets={assets} onCardClick={vi.fn()} onFavorite={vi.fn()} />,
      );

      // 所有卡片都有缩略图区 (aspect-square)
      const cards = container.querySelectorAll('[data-testid="asset-card"]');
      expect(cards.length).toBe(2);
      cards.forEach((card) => {
        const thumb = card.querySelector('.aspect-square');
        expect(thumb).toBeTruthy();
      });
    });
  });
});
