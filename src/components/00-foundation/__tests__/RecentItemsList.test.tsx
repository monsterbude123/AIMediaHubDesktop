// F.5 — RecentItemsList 组件测试
// 覆盖: 正常列表渲染, 空列表隐藏, loading 骨架
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RecentItemsList } from '../RecentItemsList';
import type { RecentItem } from '@shared/types/recentItem';

const mockItems: RecentItem[] = [
  { id: '1', name: 'test.png', path: '/a/test.png', type: 'asset', accessedAt: '2026-07-23T10:00:00Z' },
  { id: '2', name: 'model.safetensors', path: '/m/model.safetensors', type: 'model', accessedAt: '2026-07-22T08:00:00Z' },
];

describe('RecentItemsList', () => {
  it('渲染列表标题和条目', () => {
    render(<RecentItemsList items={mockItems} isLoading={false} onItemClick={vi.fn()} />);
    expect(screen.getByText('最近打开')).toBeInTheDocument();
    expect(screen.getByText('test.png')).toBeInTheDocument();
    expect(screen.getByText('model.safetensors')).toBeInTheDocument();
  });

  it('空列表且非加载中 → 不渲染', () => {
    const { container } = render(
      <RecentItemsList items={[]} isLoading={false} onItemClick={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('加载中 → 渲染骨架', () => {
    render(<RecentItemsList items={[]} isLoading={true} onItemClick={vi.fn()} />);
    // 应渲染加载骨架 (5 个 pulse div)
    const skeletons = document.querySelectorAll('.animate-pulse');
    expect(skeletons.length).toBe(5);
  });

  it('最多显示 5 条', () => {
    const manyItems: RecentItem[] = Array.from({ length: 10 }, (_, i) => ({
      id: String(i),
      name: `file-${i}.png`,
      path: `/a/file-${i}.png`,
      type: 'asset' as const,
      accessedAt: '2026-07-23T10:00:00Z',
    }));
    render(<RecentItemsList items={manyItems} isLoading={false} onItemClick={vi.fn()} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBe(5);
  });
});
