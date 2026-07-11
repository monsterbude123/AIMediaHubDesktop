/**
 * SearchFilter.contract.test.tsx — C8 Search & Filter 契约测试
 *
 * 覆盖: BDD S1 (关键词搜索), S2 (类型筛选), S3 (排序)
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { SearchBar } from '@/components/assets/SearchBar';
import { FilterBar } from '@/components/assets/FilterBar';
import { SortSelector } from '@/components/assets/SortSelector';

describe('SearchBar', () => {
  it('输入触发 onChange (含 300ms 防抖)', async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<SearchBar value="" onChange={onChange} />);

    const input = screen.getByPlaceholderText('搜索资产...');
    fireEvent.change(input, { target: { value: 'sunset' } });

    // 300ms 内不应触发
    expect(onChange).not.toHaveBeenCalled();

    // 前进 300ms
    await act(() => vi.advanceTimersByTime(300));
    expect(onChange).toHaveBeenCalledWith('sunset');

    vi.useRealTimers();
  });

  it('清除按钮清空搜索', () => {
    const onChange = vi.fn();
    render(<SearchBar value="test" onChange={onChange} />);

    // 点击清除按钮 (X icon)
    const clearBtn = screen.getByRole('button');
    fireEvent.click(clearBtn);
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('同步外部 value 变化', () => {
    const { rerender } = render(<SearchBar value="old" onChange={vi.fn()} />);
    expect(screen.getByDisplayValue('old')).toBeInTheDocument();

    rerender(<SearchBar value="new" onChange={vi.fn()} />);
    expect(screen.getByDisplayValue('new')).toBeInTheDocument();
  });
});

describe('FilterBar', () => {
  it('点击类型标签触发 onToggleFileType', () => {
    const onToggle = vi.fn();
    render(
      <FilterBar
        fileTypes={[]}
        favoriteOnly={false}
        onToggleFileType={onToggle}
        onToggleFavoriteOnly={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByText('image'));
    expect(onToggle).toHaveBeenCalledWith('image');
  });

  it('已选中类型高亮', () => {
    render(
      <FilterBar
        fileTypes={['image']}
        favoriteOnly={false}
        onToggleFileType={vi.fn()}
        onToggleFavoriteOnly={vi.fn()}
      />,
    );

    const imageLabel = screen.getByText('image').closest('label');
    expect(imageLabel?.className).toContain('bg-green-500/10');
  });

  it('仅收藏按钮切换', () => {
    const onToggleFavorite = vi.fn();
    render(
      <FilterBar
        fileTypes={[]}
        favoriteOnly={false}
        onToggleFileType={vi.fn()}
        onToggleFavoriteOnly={onToggleFavorite}
      />,
    );

    fireEvent.click(screen.getByText('仅收藏'));
    expect(onToggleFavorite).toHaveBeenCalledWith(true);
  });

  it('仅收藏已激活时高亮', () => {
    render(
      <FilterBar
        fileTypes={[]}
        favoriteOnly
        onToggleFileType={vi.fn()}
        onToggleFavoriteOnly={vi.fn()}
      />,
    );

    const favBtn = screen.getByText('仅收藏');
    expect(favBtn.className).toContain('bg-yellow-500/10');
  });
});

describe('SortSelector', () => {
  it('选择排序触发 onChange', () => {
    const onChange = vi.fn();
    render(<SortSelector sortBy="date" sortOrder="desc" onChange={onChange} />);

    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'name-asc' } });

    expect(onChange).toHaveBeenCalledWith('name', 'asc');
  });

  it('当前排序值正确显示', () => {
    render(<SortSelector sortBy="size" sortOrder="desc" onChange={vi.fn()} />);
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('size-desc');
  });
});
