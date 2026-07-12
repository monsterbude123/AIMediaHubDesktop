// src/hooks/__tests__/useQueueSse.test.tsx
// 16-bottom-panel-queue: useQueueSse Hook 单元测试
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/events.md §1.2
// M2-T4 [TDD] [CONTRACT_TEST] — 8+ 用例覆盖 8 事件 + 生命周期

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
  useQueueSse,
  __triggerMockEvent,
  __resetMockSource,
  __getMockSource,
} from '../useQueueSse';
import { useQueueStore } from '@stores/queueStore';
import type { Task } from '@shared/types/task';

function makeTask(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id,
    name: `task-${id}`,
    model: 'SD XL',
    status: 'pending',
    priority: 'normal',
    progress: 0,
    createdAt: '2026-07-12T00:00:00.000Z',
    ...overrides,
  };
}

describe('useQueueSse (生命周期)', () => {
  beforeEach(() => {
    __resetMockSource();
    useQueueStore.getState().reset();
  });

  it('active=false: 不创建 EventSource', () => {
    renderHook(() => useQueueSse({ active: false }));
    expect(__getMockSource()).toBeNull();
  });

  it('active=true: 创建 EventSource 并订阅', () => {
    renderHook(() => useQueueSse({ active: true }));
    const source = __getMockSource();
    expect(source).not.toBeNull();
    expect(source?.url).toContain('/tasks/stream');
  });

  it('卸载: 释放 EventSource', () => {
    const { unmount } = renderHook(() => useQueueSse({ active: true }));
    expect(__getMockSource()).not.toBeNull();
    unmount();
    // 引用计数归零, source 被关闭
    expect(__getMockSource()).toBeNull();
  });

  it('onopen: sseConnected=true', () => {
    renderHook(() => useQueueSse({ active: true }));
    const source = __getMockSource();
    expect(source).not.toBeNull();
    if (source) source.onopen?.();
    expect(useQueueStore.getState().sseConnected).toBe(true);
  });

  it('onerror: sseConnected=false', () => {
    renderHook(() => useQueueSse({ active: true }));
    useQueueStore.getState().setSseConnected(true);
    const source = __getMockSource();
    if (source) source.onerror?.();
    expect(useQueueStore.getState().sseConnected).toBe(false);
  });
});

describe('useQueueSse (事件处理)', () => {
  beforeEach(() => {
    __resetMockSource();
    useQueueStore.getState().reset();
    renderHook(() => useQueueSse({ active: true }));
  });

  it('task.created (camelCase): upsertTask', () => {
    const task = makeTask('task-001', { status: 'running', progress: 0 });
    __triggerMockEvent('task.created', task);
    expect(useQueueStore.getState().tasks.get('task-001')?.status).toBe('running');
  });

  it('task_created (snake_case): upsertTask (兼容)', () => {
    const task = makeTask('task-002', { status: 'pending' });
    __triggerMockEvent('task_created', task);
    expect(useQueueStore.getState().tasks.has('task-002')).toBe(true);
  });

  it('task.progress: 仅更新 progress 字段 (保留 status/name)', () => {
    useQueueStore.getState().upsertTask(makeTask('task-003', { status: 'running', progress: 0 }));
    __triggerMockEvent('task.progress', { taskId: 'task-003', progress: 75 });
    const t = useQueueStore.getState().tasks.get('task-003');
    expect(t?.progress).toBe(75);
    expect(t?.status).toBe('running');
    expect(t?.name).toBe('task-task-003');
  });

  it('task_progress (snake_case): 兼容', () => {
    useQueueStore.getState().upsertTask(makeTask('task-004', { progress: 10 }));
    __triggerMockEvent('task_progress', { task_id: 'task-004', progress: 88 });
    expect(useQueueStore.getState().tasks.get('task-004')?.progress).toBe(88);
  });

  it('task.completed: 整 task upsert', () => {
    useQueueStore.getState().upsertTask(makeTask('task-005', { status: 'running', progress: 80 }));
    __triggerMockEvent('task.completed', {
      ...makeTask('task-005', { status: 'completed', progress: 100, resultAssetId: 'asset-042' }),
    });
    const t = useQueueStore.getState().tasks.get('task-005');
    expect(t?.status).toBe('completed');
    expect(t?.resultAssetId).toBe('asset-042');
  });

  it('task.failed: 整 task upsert with errorMessage', () => {
    useQueueStore.getState().upsertTask(makeTask('task-006', { status: 'running' }));
    __triggerMockEvent('task.failed', makeTask('task-006', { status: 'failed', errorMessage: 'OOM' }));
    const t = useQueueStore.getState().tasks.get('task-006');
    expect(t?.status).toBe('failed');
    expect(t?.errorMessage).toBe('OOM');
  });

  it('task.status: 仅更新 status 字段', () => {
    useQueueStore.getState().upsertTask(makeTask('task-007', { status: 'running', progress: 50 }));
    __triggerMockEvent('task.status', { taskId: 'task-007', status: 'paused' });
    const t = useQueueStore.getState().tasks.get('task-007');
    expect(t?.status).toBe('paused');
    expect(t?.progress).toBe(50);
  });

  it('task_status (snake_case): 兼容', () => {
    useQueueStore.getState().upsertTask(makeTask('task-008', { status: 'running' }));
    __triggerMockEvent('task_status', { task_id: 'task-008', status: 'cancelled' });
    expect(useQueueStore.getState().tasks.get('task-008')?.status).toBe('cancelled');
  });

  it('任务不存在 + task.progress: 静默 no-op', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    __triggerMockEvent('task.progress', { taskId: 'nonexistent', progress: 50 });
    expect(warnSpy).not.toHaveBeenCalled(); // 不应警告
    warnSpy.mockRestore();
  });

  it('payload 缺 taskId: 警告 + 丢弃', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    __triggerMockEvent('task.progress', { progress: 50 });
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});
