// src/components/layout/__tests__/WorkbenchArea.test.tsx
// T25 — WorkbenchArea 组件测试 (≥2 tests)
// 修复 (2026-07-09): vi.mock 阻止 WorkbenchArea useEffect 调用 initDemoLayout
//   覆盖 beforeEach 设置的空 leaf root,导致 WelcomePanel 不渲染
//   - initDemoLayout 用于 dev 演示模式,在测试环境应禁用
//   - 锁定行为: 测试完全控制 workbenchStore 状态

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@shared/demo/initDemoLayout', () => ({
  initDemoLayout: vi.fn(),
}));

import WorkbenchArea from '../WorkbenchArea';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import type { ModuleDef } from '@shared/types/workbench';

const mockModule: ModuleDef = {
  id: 'assets',
  name: '资产管理',
  icon: 'Package',
  order: 10,
  component: () => <div>Assets Content</div>,
};

describe('WorkbenchArea', () => {
  beforeEach(() => {
    useModuleRegistryStore.setState({ modules: new Map() });
    useModuleRegistryStore.getState().registerModule(mockModule);
    useWorkbenchStore.setState({
      root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
      activeLeafId: null,
      draggingTab: null,
      dropZone: null,
    });
  });

  it('无 Tab 时显示 WelcomePanel', () => {
    render(<WorkbenchArea />);
    expect(screen.getByText('欢迎来到 AIGC Media Hub')).toBeInTheDocument();
  });

  it('有 Tab 时显示 SplitRoot (模块内容)', () => {
    useWorkbenchStore.getState().openModule('assets');
    render(<WorkbenchArea />);
    expect(screen.getByText('Assets Content')).toBeInTheDocument();
  });
});
