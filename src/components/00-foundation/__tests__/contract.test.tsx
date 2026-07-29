// F.11 — 00-foundation 组件 Contract 测试
// 验证所有组件 Props 传合法值时不抛异常

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  Home,
  Upload,
} from 'lucide-react';

import { ActivityBarIcon } from '../ActivityBarIcon';
import { NavLink } from '../NavLink';
import { WelcomeHeader } from '../WelcomeHeader';
import { QuickActionCard } from '../QuickActionCard';
import { RecentItemsList } from '../RecentItemsList';
import { QuickStartTips } from '../QuickStartTips';
import { EmptyState } from '../EmptyState';
import { ConnectionStatus } from '../ConnectionStatus';
import { WelcomeContent } from '../WelcomeContent';
import type { ModuleDef } from '@shared/types/workbench';
import type { RecentItem } from '@shared/types/recentItem';

const mockModule: ModuleDef = {
  id: 'home',
  name: '首页',
  icon: 'Home',
  component: () => null,
};

const mockRecentItem: RecentItem = {
  id: '1',
  name: 'test.png',
  path: '/a/test.png',
  type: 'asset',
  accessedAt: '2026-07-23T00:00:00Z',
};

describe('00-foundation components — Contract: 合法 Props 不抛异常', () => {
  it('ActivityBarIcon 正常渲染', () => {
    render(
      <ActivityBarIcon
        icon={Home}
        label="首页"
        moduleId="home"
        isActive={false}
        onClick={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: '首页' })).toBeInTheDocument();
  });

  it('NavLink 正常渲染', () => {
    render(
      <NavLink
        icon={Home}
        label="首页"
        href="/"
        isActive={false}
        onClick={vi.fn()}
      />,
    );
    expect(screen.getByText('首页')).toBeInTheDocument();
  });

  it('WelcomeHeader 正常渲染', () => {
    render(<WelcomeHeader version="1.0.0" />);
    expect(screen.getByText('AIGC Media Hub')).toBeInTheDocument();
  });

  it('QuickActionCard 正常渲染', () => {
    render(
      <QuickActionCard
        icon={Upload}
        title="导入"
        description="拖拽文件"
        onClick={vi.fn()}
      />,
    );
    expect(screen.getByText('导入')).toBeInTheDocument();
  });

  it('RecentItemsList 正常渲染', () => {
    render(
      <RecentItemsList
        items={[mockRecentItem]}
        isLoading={false}
        onItemClick={vi.fn()}
      />,
    );
    expect(screen.getByText('test.png')).toBeInTheDocument();
  });

  it('QuickStartTips 正常渲染', () => {
    render(<QuickStartTips />);
    expect(screen.getByText('快速开始')).toBeInTheDocument();
  });

  it('EmptyState 正常渲染', () => {
    render(<EmptyState title="暂无可用模块" onRetry={vi.fn()} />);
    expect(screen.getByText('暂无可用模块')).toBeInTheDocument();
  });

  it('ConnectionStatus 正常渲染', () => {
    render(<ConnectionStatus status="connected" />);
    expect(screen.getByText('就绪')).toBeInTheDocument();
  });

  it('WelcomeContent 正常渲染', () => {
    render(
      <WelcomeContent
        modules={[mockModule]}
        version="1.0.0"
        recentItems={[mockRecentItem]}
        recentLoading={false}
        registryLoading={false}
        registryError={null}
        onQuickAction={vi.fn()}
        onRecentClick={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByText('AIGC Media Hub')).toBeInTheDocument();
  });

  it('WelcomeContent loading 状态渲染 spinner', () => {
    render(
      <WelcomeContent
        modules={[]}
        version="1.0.0"
        recentItems={[]}
        recentLoading={false}
        registryLoading={true}
        registryError={null}
        onQuickAction={vi.fn()}
        onRecentClick={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('WelcomeContent 空模块 → EmptyState', () => {
    render(
      <WelcomeContent
        modules={[]}
        version="1.0.0"
        recentItems={[]}
        recentLoading={false}
        registryLoading={false}
        registryError={null}
        onQuickAction={vi.fn()}
        onRecentClick={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByText('暂无可用模块')).toBeInTheDocument();
  });
});
