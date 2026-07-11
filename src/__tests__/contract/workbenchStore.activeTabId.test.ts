import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useWorkbenchStore,
  selectActiveTabId,
  setActiveTab,
} from '@/shared/stores/workbenchStore';

describe('workbenchStore.activeTabId (Contract — C11 修复)', () => {
  beforeEach(() => {
    act(() => {
      useWorkbenchStore.setState({
        leafStates: {
          'leaf-1': {
            tabs: { 'tab-a': { id: 'tab-a', moduleId: 'ai-services' } },
            activeTabId: 'tab-a',
          },
          'leaf-2': {
            tabs: { 'tab-b': { id: 'tab-b', moduleId: 'asset-management' } },
            activeTabId: 'tab-b',
          },
        },
        activeLeafId: 'leaf-1',
      });
    });
  });

  it('happy: setActiveTab(leafId, tabId) 后 selector 立即返回 tabId', () => {
    const { result } = renderHook(() => selectActiveTabId('leaf-1'));
    act(() => {
      useWorkbenchStore.setState((state) => {
        const existingLeaf = state.leafStates?.['leaf-1'];
        const baseLeaf = existingLeaf ?? { tabs: {} as Record<string, { id: string; moduleId: string }>, activeTabId: '' as string };
        return {
          leafStates: {
            ...(state.leafStates ?? {}),
            'leaf-1': {
              ...baseLeaf,
              tabs: {
                ...baseLeaf.tabs,
                'tab-c': { id: 'tab-c', moduleId: 'ai-services' },
              },
            },
          },
        };
      });
      setActiveTab('leaf-1', 'tab-c');
    });
    expect(result.current).toBe('tab-c');
  });

  it('error: 同 Leaf 内切换 Tab，selector 响应式更新（C11 修复）', () => {
    const { result } = renderHook(() => selectActiveTabId('leaf-1'));
    expect(result.current).toBe('tab-a');
    act(() => {
      useWorkbenchStore.setState((state) => {
        const existingLeaf = state.leafStates?.['leaf-1'];
        const baseLeaf = existingLeaf ?? { tabs: {} as Record<string, { id: string; moduleId: string }>, activeTabId: '' as string };
        return {
          leafStates: {
            ...(state.leafStates ?? {}),
            'leaf-1': {
              ...baseLeaf,
              tabs: {
                ...baseLeaf.tabs,
                'tab-d': { id: 'tab-d', moduleId: 'ai-services' },
              },
            },
          },
        };
      });
      setActiveTab('leaf-1', 'tab-d');
    });
    expect(result.current).toBe('tab-d');
  });

  it('happy: 跨 Leaf 切换 activeLeafId，新 Leaf 的 activeTab 高亮', () => {
    const { result, rerender } = renderHook(
      ({ leafId }) => selectActiveTabId(leafId),
      { initialProps: { leafId: 'leaf-1' } }
    );
    expect(result.current).toBe('tab-a');
    rerender({ leafId: 'leaf-2' });
    expect(result.current).toBe('tab-b');
  });

  it('error: 未注册的 tabId 调用 setActiveTab 必须静默忽略', () => {
    const { result } = renderHook(() => selectActiveTabId('leaf-1'));
    const before = result.current;
    expect(() => {
      act(() => {
        setActiveTab('leaf-1', 'non-existent-tab');
      });
    }).not.toThrow();
    expect(result.current).toBe(before);
  });
});
