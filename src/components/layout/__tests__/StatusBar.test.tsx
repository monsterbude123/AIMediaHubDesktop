// src/components/layout/__tests__/StatusBar.test.tsx
// 16-bottom-panel-queue: StatusBar 联动测试 (M3-T3)
// Authority: spec §S5 + design.md D6

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import StatusBar from '../StatusBar';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { usePanelStore } from '@shared/stores/panelStore';
import { useQueueStore } from '@stores/queueStore';
import type { Task } from '@shared/types/task';

// mock useProblemsData 避免网络副作用
vi.mock('@/hooks/useProblemsData', () => ({
  useProblemsData: () => ({ data: { unresolved: 0 }, isLoading: false, error: null, refetch: vi.fn() }),
}));

function makeTask(id: string): Task {
  return {
    id,
    name: `task-${id}`,
    model: 'SD XL',
    status: 'running',
    priority: 'normal',
    progress: 0,
    createdAt: '2026-07-12T00:00:00.000Z',
  };
}

describe('StatusBar (16 联动)', () => {
  beforeEach(() => {
    useLayoutStore.setState({ bottomPanelExpanded: false });
    usePanelStore.setState({ activeBottomPanelTab: 'logs' });
    useQueueStore.setState({ tasks: new Map() });
  });

  it('V-SB-01: 显示「📋 0 任务」 (空 store)', () => {
    render(<StatusBar />);
    expect(screen.getByTestId('statusbar-queue-button')).toBeInTheDocument();
    expect(screen.getByTestId('statusbar-queue-button')).toHaveTextContent('📋 0 任务');
  });

  it('V-SB-02: 实时反映 useQueueStore.tasks.size', () => {
    useQueueStore.getState().batchUpdate([
      makeTask('t1'),
      makeTask('t2'),
      makeTask('t3'),
    ]);
    render(<StatusBar />);
    expect(screen.getByTestId('statusbar-queue-button')).toHaveTextContent('📋 3 任务');
  });

  it('V-SB-03: 点击 [📋 任务] 调 toggleBottomPanel + setActiveBottomPanelTab("queue")', () => {
    render(<StatusBar />);
    fireEvent.click(screen.getByTestId('statusbar-queue-button'));
    expect(useLayoutStore.getState().bottomPanelExpanded).toBe(true);
    expect(usePanelStore.getState().activeBottomPanelTab).toBe('queue');
  });

  it('V-SB-04: bottomPanelExpanded=true 时只切 Tab, 不再次 toggle', () => {
    useLayoutStore.setState({ bottomPanelExpanded: true });
    render(<StatusBar />);
    const before = useLayoutStore.getState().bottomPanelExpanded;
    fireEvent.click(screen.getByTestId('statusbar-queue-button'));
    expect(useLayoutStore.getState().bottomPanelExpanded).toBe(before);
    expect(usePanelStore.getState().activeBottomPanelTab).toBe('queue');
  });

  it('V-SB-05: 联动调用顺序: toggleBottomPanel() 先 → setActiveBottomPanelTab() 后', () => {
    const order: string[] = [];
    const origToggle = useLayoutStore.getState().toggleBottomPanel;
    const origSet = usePanelStore.getState().setActiveBottomPanelTab;
    useLayoutStore.setState({
      toggleBottomPanel: () => {
        order.push('toggle');
        origToggle();
      },
    });
    usePanelStore.setState({
      setActiveBottomPanelTab: (tab) => {
        order.push('setTab');
        origSet(tab);
      },
    });
    render(<StatusBar />);
    fireEvent.click(screen.getByTestId('statusbar-queue-button'));
    // toggle 应在 setTab 之前
    const toggleIdx = order.indexOf('toggle');
    const setTabIdx = order.indexOf('setTab');
    expect(toggleIdx).toBeLessThan(setTabIdx);
  });
});
