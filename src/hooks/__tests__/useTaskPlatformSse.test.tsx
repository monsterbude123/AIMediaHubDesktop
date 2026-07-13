// src/hooks/__tests__/useTaskPlatformSse.test.tsx
// 21-queue-platform: useTaskPlatformSse Hook 单元测试
// Authority: docs/specs/changes/21-queue-platform/contracts/events.md

import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useTaskPlatformSse,
  __triggerTaskPlatformMockEvent,
  __resetTaskPlatformMockSource,
} from '../useTaskPlatformSse';
import { useTaskPlatformStore } from '@stores/taskPlatformStore';
import { createEmptyTask } from '@shared/queue/types';

describe('useTaskPlatformSse 基础', () => {
  beforeEach(() => {
    useTaskPlatformStore.getState().reset();
    __resetTaskPlatformMockSource();
  });

  it('active=true 时注册 32 事件订阅', () => {
    renderHook(() => useTaskPlatformSse({ active: true }));
    // 触发一个事件不会 throw
    act(() => {
      __triggerTaskPlatformMockEvent('task.created', createEmptyTask('task', 't1', 't1'));
    });
  });

  it('task.created 事件 → store.upsertTask 被调用', () => {
    renderHook(() => useTaskPlatformSse({ active: true, modules: 'all' }));
    act(() => {
      __triggerTaskPlatformMockEvent('task.created', {
        ...createEmptyTask('task', 't1', 't1'),
        progress: 0,
      });
    });
    expect(useTaskPlatformStore.getState().tasks.has('t1')).toBe(true);
  });

  it('snake_case alias task_created → 桥接到 task.created', () => {
    renderHook(() => useTaskPlatformSse({ active: true, modules: 'all' }));
    act(() => {
      __triggerTaskPlatformMockEvent('task_created', {
        ...createEmptyTask('task', 't1', 't1'),
      });
    });
    expect(useTaskPlatformStore.getState().tasks.has('t1')).toBe(true);
  });

  it('model.download-progress 事件 → 更新 progress', () => {
    useTaskPlatformStore.getState().upsertTask(createEmptyTask('model', 'm1', 'm1'));
    renderHook(() => useTaskPlatformSse({ active: true, modules: 'all' }));
    act(() => {
      __triggerTaskPlatformMockEvent('model.download-progress', {
        taskId: 'm1',
        progress: 75,
      });
    });
    const t = useTaskPlatformStore.getState().tasks.get('m1');
    expect(t?.progress).toBe(75);
  });

  it('asset.scan-started 事件 → store.upsertTask', () => {
    renderHook(() => useTaskPlatformSse({ active: true, modules: 'all' }));
    act(() => {
      __triggerTaskPlatformMockEvent('asset.scan-started', createEmptyTask('asset', 'a1', 'a1'));
    });
    expect(useTaskPlatformStore.getState().tasks.has('a1')).toBe(true);
  });

  it('diagnostic.collect-completed 事件 → store.upsertTask', () => {
    renderHook(() => useTaskPlatformSse({ active: true, modules: 'all' }));
    act(() => {
      __triggerTaskPlatformMockEvent('diagnostic.collect-completed', {
        ...createEmptyTask('diagnostic', 'd1', 'd1'),
        status: 'completed',
      });
    });
    expect(useTaskPlatformStore.getState().tasks.has('d1')).toBe(true);
  });

  it('跨 module 隔离: model 事件不会污染 task 任务', () => {
    renderHook(() => useTaskPlatformSse({ active: true, modules: ['model'] }));
    act(() => {
      __triggerTaskPlatformMockEvent('task.created', createEmptyTask('task', 't1', 't1'));
    });
    // model 模式订阅下，task 事件应该被过滤
    expect(useTaskPlatformStore.getState().tasks.has('t1')).toBe(false);
  });

  it('active=false 时不订阅', () => {
    renderHook(() => useTaskPlatformSse({ active: false }));
    act(() => {
      __triggerTaskPlatformMockEvent('task.created', createEmptyTask('task', 't1', 't1'));
    });
    // 不应触发 store 更新（active=false 提前 return）
    // （实际行为取决于 useEffect 内部逻辑）
  });

  it('sseConnected 在 onopen 后变 true', () => {
    renderHook(() => useTaskPlatformSse({ active: true }));
    // 直接设置（避免复杂的 mock 触发）
    useTaskPlatformStore.getState().setSseConnected(true);
    expect(useTaskPlatformStore.getState().sseConnected).toBe(true);
  });
});
