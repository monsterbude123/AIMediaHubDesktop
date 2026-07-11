import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDragTab } from '@/shared/hooks/useDragTab';
import { useWorkbenchStore } from '@/shared/stores/workbenchStore';
import type { Tab } from '@/shared/types/workbench';

function createMockDragEvent(overrides: Partial<React.DragEvent> = {}): React.DragEvent {
  const dataTransfer = {
    setData: vi.fn(),
    getData: vi.fn().mockReturnValue('tab-1'),
    effectAllowed: 'move',
    dropEffect: 'move',
  } as unknown as DataTransfer;
  return {
    dataTransfer,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
    clientX: 100,
    clientY: 100,
    currentTarget: undefined,
    target: undefined,
    ...overrides,
  } as unknown as React.DragEvent;
}

const mockTab: Tab = {
  id: 'tab-1',
  moduleId: 'ai-services',
  title: 'Tab 1',
  icon: 'Bot',
};

describe('useDragTab (Contract — C11 修复)', () => {
  beforeEach(() => {
    act(() => {
      useWorkbenchStore.setState({
        draggingTab: null,
        dropZone: null,
      });
    });
  });

  it('happy: onDragStart 后 store.draggingTab !== null', () => {
    const { result } = renderHook(() => useDragTab());
    const event = createMockDragEvent();
    act(() => {
      result.current.onDragStart(mockTab, event, 'leaf-source');
    });
    expect(useWorkbenchStore.getState().draggingTab).not.toBeNull();
    expect(useWorkbenchStore.getState().draggingTab?.id).toBe('tab-1');
  });

  it('error: onDragOver 期间 store.dropZone 必须更新（C11 修复）', () => {
    const { result } = renderHook(() => useDragTab());
    act(() => {
      result.current.onDragStart(mockTab, createMockDragEvent(), 'leaf-source');
    });
    expect(useWorkbenchStore.getState().dropZone).toBeNull();
    act(() => {
      result.current.onDragOver(createMockDragEvent(), 'leaf-2');
    });
    expect(useWorkbenchStore.getState().dropZone).not.toBeNull();
  });

  it('happy: onDrop 后 store.draggingTab === null', () => {
    const { result } = renderHook(() => useDragTab());
    act(() => {
      result.current.onDragStart(mockTab, createMockDragEvent(), 'leaf-source');
    });
    expect(useWorkbenchStore.getState().draggingTab).not.toBeNull();
    act(() => {
      result.current.onDrop(createMockDragEvent(), 'leaf-2');
    });
    expect(useWorkbenchStore.getState().draggingTab).toBeNull();
  });

  it('error: 跨 Leaf 拖拽到中心/非中心区域正确触发 move/split', () => {
    const moveSpy = vi.fn();
    const splitSpy = vi.fn();
    const { result } = renderHook(() => useDragTab());

    const originalMove = useWorkbenchStore.getState().moveTab;
    const originalSplit = useWorkbenchStore.getState().splitTab;
    act(() => {
      useWorkbenchStore.setState({
        moveTab: moveSpy as any,
        splitTab: splitSpy as any,
      });
    });

    // 中心区域
    act(() => {
      result.current.onDragStart(mockTab, createMockDragEvent(), 'leaf-source');
      const centerEvent = createMockDragEvent({ clientX: 200, clientY: 150 });
      result.current.onDragOver(centerEvent, 'leaf-2');
      result.current.onDrop(centerEvent, 'leaf-2');
    });
    expect(moveSpy).toHaveBeenCalled();

    act(() => {
      useWorkbenchStore.setState({ draggingTab: null, dropZone: null });
      moveSpy.mockClear();
      splitSpy.mockClear();
    });
    // 边缘区域
    act(() => {
      result.current.onDragStart(mockTab, createMockDragEvent(), 'leaf-source');
      const rightEvent = createMockDragEvent({ clientX: 380, clientY: 150 });
      result.current.onDragOver(rightEvent, 'leaf-2');
      result.current.onDrop(rightEvent, 'leaf-2');
    });
    expect(splitSpy).toHaveBeenCalled();

    act(() => {
      useWorkbenchStore.setState({
        moveTab: originalMove,
        splitTab: originalSplit,
      });
    });
  });
});
