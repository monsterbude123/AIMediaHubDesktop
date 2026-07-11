// src/__tests__/e2e/drop-zones.test.tsx
// E2E 验证：拖拽 9 宫格落点 + store 联动
//
// 验证以下端到端流：
// 1) computeDropZone 对 9 个坐标返回正确 zone
// 2) store.moveTab / store.splitTab 在对应 zone 被触发
// 3) 真实场景：拖到 right → split(row)，拖到 center → move

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { computeDropZone } from '@shared/utils/dropZone';
import { useDragTab } from '@shared/hooks/useDragTab';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import type { Tab } from '@shared/types/workbench';
import type { DropZone } from '@shared/types/workbench';

const mockTab: Tab = {
  id: 'tab-1',
  moduleId: 'ai-services',
  title: 'Tab 1',
  icon: 'Bot',
};

function makeRect(w = 900, h = 600): DOMRect {
  return {
    x: 0,
    y: 0,
    width: w,
    height: h,
    left: 0,
    top: 0,
    right: w,
    bottom: h,
    toJSON: () => ({}),
  };
}

function createMockEvent(
  clientX: number,
  clientY: number,
  rect: DOMRect
): React.DragEvent {
  const dataTransfer = {
    setData: vi.fn(),
    getData: vi.fn().mockReturnValue(''),
    setDragImage: vi.fn(),
    effectAllowed: 'move',
    dropEffect: 'move',
  } as unknown as DataTransfer;
  // currentTarget 需要 getBoundingClientRect + contains 方法
  const currentTarget = {
    getBoundingClientRect: () => rect,
    contains: (_n: Node | null) => false,
  } as unknown as HTMLElement;
  return {
    dataTransfer,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
    clientX,
    clientY,
    currentTarget,
    target: currentTarget,
  } as unknown as React.DragEvent;
}

describe('E2E: 9 宫格落点 + store 联动', () => {
  beforeEach(() => {
    act(() => {
      useWorkbenchStore.setState({
        root: { type: 'leaf', id: 'initial', tabs: [], activeTabId: null },
        activeLeafId: 'initial',
        draggingTab: null,
        dropZone: null,
      });
    });
  });

  // ─── 9 宫格算法准确性 ───

  const cases: Array<{ name: string; x: number; y: number; zone: DropZone }> = [
    { name: '左上角', x: 50, y: 30, zone: 'topLeft' },
    { name: '正上', x: 450, y: 30, zone: 'up' },
    { name: '右上角', x: 850, y: 30, zone: 'topRight' },
    { name: '正左', x: 50, y: 300, zone: 'left' },
    { name: '中心', x: 450, y: 300, zone: 'center' },
    { name: '正右', x: 850, y: 300, zone: 'right' },
    { name: '左下角', x: 50, y: 570, zone: 'bottomLeft' },
    { name: '正下', x: 450, y: 570, zone: 'down' },
    { name: '右下角', x: 850, y: 570, zone: 'bottomRight' },
  ];

  cases.forEach((c) => {
    it(`9 宫格坐标 (${c.x},${c.y}) → ${c.zone}（${c.name}）`, () => {
      const rect = makeRect(900, 600);
      const result = computeDropZone(c.x, c.y, rect);
      expect(result.zone).toBe(c.zone);
      expect(result.denied).toBe(false);
    });
  });

  // ─── useDragTab 落点 → store.dropZone 同步 ───

  it('dragOver 触发后 store.dropZone.zone 立即更新', () => {
    const { result } = renderHook(() => useDragTab());
    act(() => {
      result.current.onDragStart(mockTab, createMockEvent(0, 0, makeRect()), 'initial');
    });
    expect(useWorkbenchStore.getState().dropZone).toBeNull();

    act(() => {
      result.current.onDragOver(createMockEvent(850, 300, makeRect()), 'leaf-2');
    });

    expect(useWorkbenchStore.getState().dropZone?.zone).toBe('right');
    expect(useWorkbenchStore.getState().dropZone?.targetLeafId).toBe('leaf-2');
  });

  it('center 区域 onDrop 触发 moveTab；right 区域 onDrop 触发 splitTab', () => {
    const moveSpy = vi.spyOn(useWorkbenchStore.getState(), 'moveTab');
    const splitSpy = vi.spyOn(useWorkbenchStore.getState(), 'splitTab');

    const { result } = renderHook(() => useDragTab());

    // 中心 → move
    act(() => {
      result.current.onDragStart(mockTab, createMockEvent(0, 0, makeRect()), 'initial');
      const e = createMockEvent(450, 300, makeRect());
      result.current.onDragOver(e, 'leaf-2');
      result.current.onDrop(e, 'leaf-2');
    });
    expect(moveSpy).toHaveBeenCalled();

    // 清理 + 准备 split 测试
    act(() => {
      useWorkbenchStore.setState({ draggingTab: null, dropZone: null });
      moveSpy.mockClear();
      splitSpy.mockClear();
    });

    // 右侧 → split
    act(() => {
      result.current.onDragStart(mockTab, createMockEvent(0, 0, makeRect()), 'initial');
      const e = createMockEvent(850, 300, makeRect());
      result.current.onDragOver(e, 'leaf-2');
      result.current.onDrop(e, 'leaf-2');
    });
    expect(splitSpy).toHaveBeenCalled();
  });

  it('up/down 区域触发 splitTab（垂直分屏）', () => {
    const splitSpy = vi.spyOn(useWorkbenchStore.getState(), 'splitTab');
    const { result } = renderHook(() => useDragTab());

    // up
    act(() => {
      result.current.onDragStart(mockTab, createMockEvent(0, 0, makeRect()), 'initial');
      const e = createMockEvent(450, 30, makeRect());
      result.current.onDragOver(e, 'leaf-2');
      result.current.onDrop(e, 'leaf-2');
    });
    expect(splitSpy).toHaveBeenCalled();
  });

  it('onDragLeave 清除 store.dropZone', () => {
    const { result } = renderHook(() => useDragTab());
    // 分开 act 让 React 在两次调用之间完成 state commit，避免 useCallback 闭包抓到旧 draggingTab
    act(() => {
      result.current.onDragStart(mockTab, createMockEvent(0, 0, makeRect()), 'initial');
    });
    act(() => {
      result.current.onDragOver(createMockEvent(850, 300, makeRect()), 'leaf-2');
    });
    expect(useWorkbenchStore.getState().dropZone).not.toBeNull();

    act(() => {
      result.current.onDragLeave(createMockEvent(0, 0, makeRect()));
    });
    // 注：onDragLeave 内部检查 currentTarget.contains(relatedTarget)；
    // 当 relatedTarget 为 null/undefined 时，target.contains(null) === false（DOM 标准），
    // 所以会清空 dropZone。
    expect(useWorkbenchStore.getState().dropZone).toBeNull();
  });

  it('onDragEnd 清除 draggingTab 和 dropZone', () => {
    const { result } = renderHook(() => useDragTab());
    act(() => {
      result.current.onDragStart(mockTab, createMockEvent(0, 0, makeRect()), 'initial');
    });
    act(() => {
      result.current.onDragOver(createMockEvent(850, 300, makeRect()), 'leaf-2');
    });
    expect(useWorkbenchStore.getState().draggingTab).not.toBeNull();
    expect(useWorkbenchStore.getState().dropZone).not.toBeNull();

    act(() => {
      result.current.onDragEnd();
    });
    expect(useWorkbenchStore.getState().draggingTab).toBeNull();
    expect(useWorkbenchStore.getState().dropZone).toBeNull();
  });
});
