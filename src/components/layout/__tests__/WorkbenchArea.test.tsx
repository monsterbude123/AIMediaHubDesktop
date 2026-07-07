// src/components/layout/__tests__/WorkbenchArea.test.tsx
// T25 — WorkbenchArea 组件测试 (≥2 tests)

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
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
