// src/components/layout/__tests__/CommandPalette.test.tsx
// Phase 4: CommandPalette 测试

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CommandPalette } from '../CommandPalette';
import type { CommandPaletteModule } from '../CommandPalette';

const mockModules: CommandPaletteModule[] = [
  { id: 'assets', name: '资产管理', icon: 'Package' },
  { id: 'ai-services', name: 'AI 服务', icon: 'Bot' },
  { id: 'tasks', name: '任务队列', icon: 'ListTodo' },
  { id: 'tags', name: '标签管理', icon: 'Tags' },
];

const defaultProps = {
  open: true,
  onClose: vi.fn(),
  modules: mockModules,
  onActivateModule: vi.fn(),
};

describe('CommandPalette (Phase 4 ADDED)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('open=true 时渲染', () => {
    render(<CommandPalette {...defaultProps} />);
    expect(screen.getByTestId('command-palette')).toBeInTheDocument();
    expect(screen.getByTestId('command-palette-input')).toBeInTheDocument();
  });

  it('open=false 时不渲染', () => {
    render(<CommandPalette {...defaultProps} open={false} />);
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument();
  });

  it('渲染所有模块', () => {
    render(<CommandPalette {...defaultProps} />);
    expect(screen.getByTestId('command-palette-item-assets')).toBeInTheDocument();
    expect(screen.getByTestId('command-palette-item-ai-services')).toBeInTheDocument();
    expect(screen.getByTestId('command-palette-item-tasks')).toBeInTheDocument();
    expect(screen.getByTestId('command-palette-item-tags')).toBeInTheDocument();
  });

  it('搜索过滤（case-insensitive）', () => {
    render(<CommandPalette {...defaultProps} />);
    const input = screen.getByTestId('command-palette-input');

    fireEvent.change(input, { target: { value: '资产' } });
    expect(screen.getByTestId('command-palette-item-assets')).toBeInTheDocument();
    expect(screen.queryByTestId('command-palette-item-tasks')).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'ai' } });
    expect(screen.getByTestId('command-palette-item-ai-services')).toBeInTheDocument();
    expect(screen.queryByTestId('command-palette-item-assets')).not.toBeInTheDocument();
  });

  it('无匹配时显示空态', () => {
    render(<CommandPalette {...defaultProps} />);
    fireEvent.change(screen.getByTestId('command-palette-input'), {
      target: { value: 'zzz_nonexistent' },
    });
    expect(screen.getByText('未找到匹配的模块')).toBeInTheDocument();
  });

  it('Enter 选择当前高亮模块', () => {
    const onActivateModule = vi.fn();
    const onClose = vi.fn();
    render(
      <CommandPalette {...defaultProps} onActivateModule={onActivateModule} onClose={onClose} />,
    );

    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Enter' });
    expect(onActivateModule).toHaveBeenCalledWith('assets');
    expect(onClose).toHaveBeenCalled();
  });

  it('Escape 关闭', () => {
    const onClose = vi.fn();
    render(<CommandPalette {...defaultProps} onClose={onClose} />);

    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('↑↓ 键盘导航', () => {
    render(<CommandPalette {...defaultProps} />);
    const input = screen.getByTestId('command-palette-input');

    // Default: first item selected (index 0 = 'assets')
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    // Now selectedIndex = 1
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(defaultProps.onActivateModule).toHaveBeenCalledWith('ai-services');
  });

  it('点击遮罩关闭', () => {
    const onClose = vi.fn();
    render(<CommandPalette {...defaultProps} onClose={onClose} />);

    fireEvent.click(screen.getByTestId('command-palette-backdrop'));
    expect(onClose).toHaveBeenCalled();
  });

  it('鼠标 hover 切换选中项', () => {
    render(<CommandPalette {...defaultProps} />);

    fireEvent.mouseEnter(screen.getByTestId('command-palette-item-tasks'));
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Enter' });
    expect(defaultProps.onActivateModule).toHaveBeenCalledWith('tasks');
  });

  it('点击模块项选择', () => {
    render(<CommandPalette {...defaultProps} />);

    fireEvent.click(screen.getByTestId('command-palette-item-tags'));
    expect(defaultProps.onActivateModule).toHaveBeenCalledWith('tags');
  });

  it('↑ 键盘导航不超出范围', () => {
    render(<CommandPalette {...defaultProps} />);
    const input = screen.getByTestId('command-palette-input');

    // At top, ArrowUp should stay at 0
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(defaultProps.onActivateModule).toHaveBeenCalledWith('assets');
  });

  it('↓ 键盘导航不超出范围', () => {
    const onActivateModule = vi.fn();
    render(<CommandPalette {...defaultProps} onActivateModule={onActivateModule} />);
    const input = screen.getByTestId('command-palette-input');

    // Go to bottom
    act(() => {
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      fireEvent.keyDown(input, { key: 'ArrowDown' }); // 4 items, should be at index 3
    });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onActivateModule).toHaveBeenCalledWith('tags');
  });

  it('过滤后 ↓ 导航限制为过滤结果数', () => {
    const onActivateModule = vi.fn();
    render(<CommandPalette {...defaultProps} onActivateModule={onActivateModule} />);
    const input = screen.getByTestId('command-palette-input');

    // Filter to a single item
    fireEvent.change(input, { target: { value: 'ai' } });
    // Only 'ai-services' matches
    act(() => {
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      fireEvent.keyDown(input, { key: 'ArrowDown' }); // Should stay at 0
    });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onActivateModule).toHaveBeenCalledWith('ai-services');
  });
});
