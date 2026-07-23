// F.3 — WelcomeHeader 组件测试
// 覆盖: 标题渲染, 版本号显示, 副标题
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WelcomeHeader } from '../WelcomeHeader';

describe('WelcomeHeader', () => {
  it('渲染应用标题和版本号', () => {
    render(<WelcomeHeader version="1.0.0" />);
    expect(screen.getByText('AIGC Media Hub')).toBeInTheDocument();
    expect(screen.getByText('v1.0.0')).toBeInTheDocument();
  });

  it('渲染副标题', () => {
    render(<WelcomeHeader version="0.1.0" />);
    expect(screen.getByText(/一站式 AIGC 媒资管理中心/)).toBeInTheDocument();
  });

  it('h1 使用 2xl bold 样式', () => {
    render(<WelcomeHeader version="0.1.0" />);
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.className).toContain('text-2xl');
    expect(h1.className).toContain('font-bold');
  });
});
