// F.6 — QuickStartTips 组件测试
// 覆盖: 3 条提示渲染
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QuickStartTips } from '../QuickStartTips';

describe('QuickStartTips', () => {
  it('渲染标题 "快速开始"', () => {
    render(<QuickStartTips />);
    expect(screen.getByText('快速开始')).toBeInTheDocument();
  });

  it('渲染 3 条提示', () => {
    render(<QuickStartTips />);
    expect(screen.getByText(/打开命令面板/)).toBeInTheDocument();
    expect(screen.getByText(/拖拽标签页可分屏/)).toBeInTheDocument();
    expect(screen.getByText(/右键文件可打开属性面板/)).toBeInTheDocument();
  });
});
