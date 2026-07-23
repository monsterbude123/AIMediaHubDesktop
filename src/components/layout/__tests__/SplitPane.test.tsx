// src/components/layout/__tests__/SplitPane.test.tsx
// Phase 3: SplitPane 组件测试

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import SplitPane from '../SplitPane';
import type { SplitBranch, SplitNode } from '@shared/types/workbench';

const mockRenderLeaf = vi.fn((child: SplitNode) => (
  <div data-testid={`leaf-${child.id}`}>{child.id}</div>
));
const mockRenderSplit = vi.fn((child: SplitNode) => (
  <div data-testid={`nested-split-${child.id}`}>{child.id}</div>
));
const mockSetSizes = vi.fn();

const simpleSplit: SplitBranch = {
  type: 'split',
  id: 'split-1',
  direction: 'row' as const,
  sizes: [50, 50],
  children: [
    {
      type: 'leaf',
      id: 'leaf-a',
      tabs: [{ id: 'tab-1', moduleId: 'assets', title: '资产管理', icon: 'Package' }],
      activeTabId: 'tab-1',
    },
    {
      type: 'leaf',
      id: 'leaf-b',
      tabs: [{ id: 'tab-2', moduleId: 'ai-services', title: 'AI服务', icon: 'Bot' }],
      activeTabId: 'tab-2',
    },
  ],
};

const defaultProps = {
  split: simpleSplit,
  renderLeaf: mockRenderLeaf,
  renderSplit: mockRenderSplit,
  isCollapsed: () => false,
  onToggleCollapse: vi.fn(),
  onSetSplitSizes: mockSetSizes,
};

describe('SplitPane (Phase 3 — ADDED)', () => {
  beforeEach(() => {
    mockRenderLeaf.mockClear();
    mockRenderSplit.mockClear();
    mockSetSizes.mockClear();
  });

  it('渲染 2 个 leaf 子节点', () => {
    render(<SplitPane {...defaultProps} />);
    expect(screen.getByTestId('leaf-leaf-a')).toBeInTheDocument();
    expect(screen.getByTestId('leaf-leaf-b')).toBeInTheDocument();
  });

  it('渲染分隔线 handle', () => {
    render(<SplitPane {...defaultProps} />);
    const handle = screen.getByRole('separator');
    expect(handle).toBeInTheDocument();
    expect(handle).toHaveAttribute('aria-orientation', 'vertical');
  });

  it('row 方向 → flex-row', () => {
    const { container } = render(<SplitPane {...defaultProps} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.flexDirection).toBe('row');
  });

  it('column 方向 → flex-column', () => {
    const columnSplit: SplitBranch = {
      ...simpleSplit,
      direction: 'column' as const,
    };
    const { container } = render(<SplitPane {...defaultProps} split={columnSplit} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.flexDirection).toBe('column');
  });

  it('嵌套 Split 渲染子 Split', () => {
    const nestedSplit: SplitBranch = {
      type: 'split',
      id: 'split-root',
      direction: 'row' as const,
      sizes: [50, 50],
      children: [
        {
          type: 'leaf',
          id: 'leaf-left',
          tabs: [{ id: 'tab-1', moduleId: 'assets', title: '资产管理', icon: 'Package' }],
          activeTabId: 'tab-1',
        },
        {
          type: 'split',
          id: 'split-nested',
          direction: 'column' as const,
          sizes: [50, 50],
          children: [
            {
              type: 'leaf',
              id: 'leaf-tr',
              tabs: [{ id: 'tab-2', moduleId: 'ai-services', title: 'AI服务', icon: 'Bot' }],
              activeTabId: 'tab-2',
            },
            {
              type: 'leaf',
              id: 'leaf-br',
              tabs: [{ id: 'tab-3', moduleId: 'tasks', title: '任务', icon: 'ListTodo' }],
              activeTabId: 'tab-3',
            },
          ],
        },
      ],
    };
    render(<SplitPane {...defaultProps} split={nestedSplit} />);
    expect(screen.getByTestId('leaf-leaf-left')).toBeInTheDocument();
    expect(screen.getByTestId('nested-split-split-nested')).toBeInTheDocument();
  });
});
