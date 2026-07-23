// src/components/layout/__tests__/WorkbenchArea.test.tsx
// T25 — WorkbenchArea 组件测试 (Phase 3 更新)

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
    localStorage.clear();
    useModuleRegistryStore.setState({ modules: new Map() });
    useModuleRegistryStore.getState().registerModule(mockModule);
    useWorkbenchStore.setState({
      root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
      activeLeafId: null,
      draggingTab: null,
      dropZone: null,
    });
  });

  it('无 Tab 时显示空态占位 (Phase 3: Package icon)', () => {
    render(<WorkbenchArea />);
    expect(screen.getByText('选择一个文件开始浏览')).toBeInTheDocument();
    expect(screen.getByText('使用 Ctrl+P 快速打开文件')).toBeInTheDocument();
  });

  it('有 Tab 时显示 SplitRoot (模块内容)', () => {
    useWorkbenchStore.getState().openModule('assets');
    render(<WorkbenchArea />);
    expect(screen.getByText('Assets Content')).toBeInTheDocument();
  });
});
