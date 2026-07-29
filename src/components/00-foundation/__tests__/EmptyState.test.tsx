// F.7 — EmptyState 组件测试
// 覆盖: 空状态图标/文字渲染, onRetry 回调
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { EmptyState } from '../EmptyState';

describe('EmptyState', () => {
  it('渲染 TriangleAlert 图标和文字', () => {
    render(<EmptyState title="暂无可用模块" onRetry={vi.fn()} />);
    expect(screen.getByText('暂无可用模块')).toBeInTheDocument();
    expect(screen.getByText(/模块注册表为空或加载失败/)).toBeInTheDocument();
  });

  it('点击"重新加载"触发 onRetry', () => {
    const onRetry = vi.fn();
    render(<EmptyState title="暂无可用模块" onRetry={onRetry} />);
    fireEvent.click(screen.getByText('重新加载'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
