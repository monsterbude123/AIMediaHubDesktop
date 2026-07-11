/**
 * AssetCard.test.tsx — v4.1 增量 (T3.5) 单元测试
 *
 * 覆盖 BDD 场景:
 *   - S1: 网格视图缩略图 1:1 比例 (aspect-square)
 *   - S2: hover 卡片显示 overlay (4 个图标按钮)
 *   - S3: AIGC 徽标条件渲染 (仅 technical_meta.source_tool 存在)
 *
 * 配合 design.md §3 D3 决策 + assets-module-view.md §3.1-3.3 原型
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AssetCard } from '@/components/assets/AssetCard';
import type { AssetSummary } from '@/shared/types/asset';

function makeAsset(overrides: Partial<AssetSummary> = {}): AssetSummary {
  return {
    id: 1,
    file_name: 'test.png',
    file_path: '/tmp/test.png',
    file_type: 'image',
    is_favorite: false,
    ...overrides,
  };
}

describe('AssetCard (v4.1 增量 D3)', () => {
  describe('S1: 缩略图 1:1 比例 (T3.1)', () => {
    it('网格视图缩略图区使用 aspect-square 类', () => {
      const { container } = render(<AssetCard asset={makeAsset()} viewMode="grid" />);
      // 找到缩略图容器 (data-testid 来自 AssetCard 渲染)
      const card = container.querySelector('[data-testid="asset-card"]');
      expect(card).toBeTruthy();
      // 缩略图区: aspect-square class
      const thumb = card?.querySelector('div');
      expect(thumb?.className).toContain('aspect-square');
      // 不能再使用 h-40 (旧实现)
      expect(thumb?.className).not.toContain('h-40');
    });

    it('缩略图 img 标签使用 object-cover 类', () => {
      const asset = makeAsset({ thumbnail_path: '/thumb.png' });
      const { container } = render(<AssetCard asset={asset} viewMode="grid" />);
      const img = container.querySelector('img');
      expect(img).toBeTruthy();
      expect(img?.className).toContain('object-cover');
    });
  });

  describe('S2: hover overlay (T3.2)', () => {
    it('hover overlay 默认 opacity-0 不可见', () => {
      const { container } = render(<AssetCard asset={makeAsset()} viewMode="grid" />);
      const overlay = container.querySelector('[data-testid="hover-overlay"]');
      expect(overlay).toBeTruthy();
      // 默认 opacity-0 + group-hover:opacity-100
      expect(overlay?.className).toContain('opacity-0');
      expect(overlay?.className).toContain('group-hover:opacity-100');
      expect(overlay?.className).toContain('bg-black/50');
      expect(overlay?.className).toContain('transition-opacity');
    });

    it('hover overlay 包含 4 个图标按钮 (收藏/详情/复制路径/删除)', () => {
      const { container } = render(<AssetCard asset={makeAsset()} viewMode="grid" />);
      expect(container.querySelector('[data-testid="overlay-favorite"]')).toBeTruthy();
      expect(container.querySelector('[data-testid="overlay-info"]')).toBeTruthy();
      expect(container.querySelector('[data-testid="overlay-copy"]')).toBeTruthy();
      expect(container.querySelector('[data-testid="overlay-delete"]')).toBeTruthy();
    });

    it('点击 overlay 收藏按钮触发 onFavorite 回调', () => {
      const onFavorite = vi.fn();
      const { container } = render(
        <AssetCard asset={makeAsset()} viewMode="grid" onFavorite={onFavorite} />,
      );
      const favBtn = container.querySelector(
        '[data-testid="overlay-favorite"]',
      ) as HTMLButtonElement;
      fireEvent.click(favBtn);
      expect(onFavorite).toHaveBeenCalledTimes(1);
    });

    it('点击 overlay 详情按钮触发 onClick 回调', () => {
      const onClick = vi.fn();
      const { container } = render(
        <AssetCard asset={makeAsset()} viewMode="grid" onClick={onClick} />,
      );
      const infoBtn = container.querySelector(
        '[data-testid="overlay-info"]',
      ) as HTMLButtonElement;
      fireEvent.click(infoBtn);
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('overlay 按钮点击不触发卡片 onClick (event.stopPropagation)', () => {
      const onClick = vi.fn();
      const onFavorite = vi.fn();
      const { container } = render(
        <AssetCard
          asset={makeAsset()}
          viewMode="grid"
          onClick={onClick}
          onFavorite={onFavorite}
        />,
      );
      // 点击 overlay 收藏按钮 — 只应触发 onFavorite，不触发 onClick
      const favBtn = container.querySelector(
        '[data-testid="overlay-favorite"]',
      ) as HTMLButtonElement;
      fireEvent.click(favBtn);
      expect(onFavorite).toHaveBeenCalledTimes(1);
      expect(onClick).not.toHaveBeenCalled();
    });
  });

  describe('S3: AIGC 徽标条件渲染 (T3.3)', () => {
    it('technical_meta.source_tool 不存在时不显示 AIGC 徽标', () => {
      const asset = makeAsset({
        technical_meta: { width: 1024, height: 1024 },
      });
      const { container } = render(<AssetCard asset={asset} viewMode="grid" />);
      const badge = container.querySelector('[data-testid="aigc-badge"]');
      expect(badge).toBeNull();
    });

    it('technical_meta 缺失时不显示 AIGC 徽标', () => {
      const asset = makeAsset();
      const { container } = render(<AssetCard asset={asset} viewMode="grid" />);
      const badge = container.querySelector('[data-testid="aigc-badge"]');
      expect(badge).toBeNull();
    });

    it('AIGC 徽标位于右上角 (top-2 right-2) 且尺寸 text-[10px]', () => {
      // 通过 technical_meta.source_tool = 'comfyui' 模拟 AIGC 资产
      const asset = makeAsset({
        technical_meta: { width: 1024, height: 1024, source_tool: 'comfyui' },
      });
      const { container } = render(<AssetCard asset={asset} viewMode="grid" />);
      const badge = container.querySelector('[data-testid="aigc-badge"]');
      expect(badge).toBeTruthy();
      expect(badge?.className).toContain('top-2');
      expect(badge?.className).toContain('right-2');
      expect(badge?.className).toContain('text-[10px]');
      expect(badge?.textContent).toBe('AIGC');
    });
  });

  describe('回归: T3.4 文件名 truncate + 类型 text-xs', () => {
    it('文件名 truncate + text-sm + 类型 text-xs', () => {
      render(<AssetCard asset={makeAsset({ file_name: 'long-file-name.png' })} viewMode="grid" />);
      const nameEl = screen.getByText('long-file-name.png');
      expect(nameEl.className).toContain('truncate');
      expect(nameEl.className).toContain('text-sm');
      const typeEl = screen.getByText('image');
      expect(typeEl.className).toContain('text-xs');
    });
  });
});
