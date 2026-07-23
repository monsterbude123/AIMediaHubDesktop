// src/components/layout/__tests__/LeafPane.test.tsx
// Phase 3: LeafPane 组件测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import LeafPane from '../LeafPane';
import type { LeafNode } from '@shared/types/workbench';

const MockAssetView = () => <div data-testid="module-content">Assets Content</div>;
const MockAIServiceView = () => <div data-testid="module-content">AI Content</div>;

const baseLeaf: LeafNode = {
  type: 'leaf',
  id: 'leaf-1',
  tabs: [
    { id: 'tab-1', moduleId: 'assets', title: '资产管理', icon: 'Package' },
  ],
  activeTabId: 'tab-1',
};

const defaultProps = {
  leaf: baseLeaf,
  showPerLeafTabBar: false,
  draggingTab: false,
  dropZone: null as any,
  denied: false,
  moduleComponents: { assets: MockAssetView },
  onSetActiveTab: vi.fn(),
  onCloseTab: vi.fn(),
  onNewTab: vi.fn(),
  onDragOver: vi.fn(),
  onDragLeave: vi.fn(),
  onDrop: vi.fn(),
};

describe('LeafPane (Phase 3 — ADDED)', () => {
  it('渲染 activeTab 对应的模块组件', () => {
    render(<LeafPane {...defaultProps} />);
    expect(screen.getByTestId('module-content')).toBeInTheDocument();
    expect(screen.getByText('Assets Content')).toBeInTheDocument();
  });

  it('非分屏模式不显示 per-leaf TabBar', () => {
    render(<LeafPane {...defaultProps} showPerLeafTabBar={false} />);
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('分屏模式显示 per-leaf TabBar', () => {
    render(<LeafPane {...defaultProps} showPerLeafTabBar={true} />);
    expect(screen.getByRole('tab')).toBeInTheDocument();
    expect(screen.getByText('资产管理')).toBeInTheDocument();
  });

  it('无 activeTab 时显示空态', () => {
    const emptyLeaf: LeafNode = {
      type: 'leaf',
      id: 'leaf-1',
      tabs: [],
      activeTabId: null,
    };
    render(<LeafPane {...defaultProps} leaf={emptyLeaf} />);
    expect(screen.getByText('没有打开的标签页')).toBeInTheDocument();
  });

  it('有 data-leaf-id 属性', () => {
    const { container } = render(<LeafPane {...defaultProps} />);
    expect(container.querySelector('[data-leaf-id="leaf-1"]')).toBeInTheDocument();
  });

  it('有多个 tabs 且分屏模式时 TabBar 有多个 tab', () => {
    const multiLeaf: LeafNode = {
      type: 'leaf',
      id: 'leaf-x',
      tabs: [
        { id: 'tab-1', moduleId: 'assets', title: '资产管理', icon: 'Package' },
        { id: 'tab-2', moduleId: 'ai-services', title: 'AI服务', icon: 'Bot' },
      ],
      activeTabId: 'tab-1',
    };
    const multiComponents = { assets: MockAssetView, 'ai-services': MockAIServiceView };
    render(
      <LeafPane
        {...defaultProps}
        leaf={multiLeaf}
        moduleComponents={multiComponents}
        showPerLeafTabBar={true}
      />,
    );
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByText('AI服务')).toBeInTheDocument();
  });

  it('dirty tab 显示圆点', () => {
    const dirtyLeaf: LeafNode = {
      type: 'leaf',
      id: 'leaf-d',
      tabs: [
        { id: 'tab-1', moduleId: 'assets', title: '资产管理', icon: 'Package', dirty: true },
      ],
      activeTabId: 'tab-1',
    };
    render(<LeafPane {...defaultProps} leaf={dirtyLeaf} showPerLeafTabBar={true} />);
    expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument();
  });
});
