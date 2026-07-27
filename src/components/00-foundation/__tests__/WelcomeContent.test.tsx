// WelcomeContent 组件测试
// 覆盖: 默认渲染（Header + Cards + RecentItems + Tips）、EmptyState 分支、Loading 骨架屏
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WelcomeContent } from '../WelcomeContent';
import type { ModuleDef } from '@shared/types/workbench';
import type { RecentItem } from '@shared/types/recentItem';

const mockModule: ModuleDef = {
  id: 'test-module',
  name: 'Test Module',
  icon: 'TestIcon',
  component: () => null,
};

const mockRecentItem: RecentItem = {
  id: '1',
  name: 'test.png',
  path: '/a/test.png',
  type: 'asset',
  accessedAt: '2026-07-23T00:00:00Z',
};

function defaultProps(overrides: Record<string, unknown> = {}) {
  return {
    modules: [mockModule],
    version: '1.0.0',
    recentItems: [mockRecentItem],
    recentLoading: false,
    registryLoading: false,
    registryError: null,
    onQuickAction: vi.fn(),
    onRecentClick: vi.fn(),
    onRetry: vi.fn(),
    ...overrides,
  };
}

describe('WelcomeContent', () => {
  // ── 默认渲染 ──
  it('渲染 WelcomeHeader + QuickActionCard Grid + RecentItemsList + QuickStartTips', () => {
    render(<WelcomeContent {...defaultProps()} />);

    // Header
    expect(screen.getByText('AIGC Media Hub')).toBeInTheDocument();

    // QuickActionCard: 4 张卡片（每张含 h3 标题）
    const cardTitles = screen.getAllByRole('heading', { level: 3 });
    expect(cardTitles.length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText('导入资产')).toBeInTheDocument();
    expect(screen.getByText('新建任务')).toBeInTheDocument();
    expect(screen.getByText('模型管理')).toBeInTheDocument();
    expect(screen.getByText('AI 服务')).toBeInTheDocument();

    // RecentItemsList
    expect(screen.getByText('最近打开')).toBeInTheDocument();
    expect(screen.getByText('test.png')).toBeInTheDocument();

    // QuickStartTips
    expect(screen.getByText('快速开始')).toBeInTheDocument();
  });

  // ── EmptyState 分支（modules=[] 时隐藏列表区域）─
  it('modules 为空数组时渲染 EmptyState', () => {
    render(<WelcomeContent {...defaultProps({ modules: [] })} />);
    expect(screen.getByText('暂无可用模块')).toBeInTheDocument();
    expect(screen.queryByText('最近打开')).not.toBeInTheDocument();
  });

  // ── Loading 骨架屏 ──
  it('registryLoading=true 时显示加载 spinner', () => {
    render(<WelcomeContent {...defaultProps({ registryLoading: true })} />);
    const spinner = screen.getByRole('status');
    expect(spinner).toBeInTheDocument();
    expect(spinner).toHaveAttribute('aria-label', '加载中');
    // Loading 状态下不应渲染内容
    expect(screen.queryByText('AIGC Media Hub')).not.toBeInTheDocument();
  });

  // ── Error 分支 ──
  it('registryError 非空时渲染 EmptyState', () => {
    render(<WelcomeContent {...defaultProps({ registryError: new Error('fail') })} />);
    expect(screen.getByText('暂无可用模块')).toBeInTheDocument();
  });
});
