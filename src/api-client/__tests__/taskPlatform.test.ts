// src/api-client/__tests__/taskPlatform.test.ts
// 21-queue-platform: taskPlatformApi 单元测试
// Authority: docs/specs/changes/21-queue-platform/contracts/api-contracts.md

import { describe, it, expect, beforeEach } from 'vitest';
import {
  taskPlatformApi,
  validateTaskPlatformParams,
  buildTaskPlatformUrl,
  getTaskPlatformSseUrl,
  setUseMockApiTaskPlatform,
} from '../taskPlatform';

describe('validateTaskPlatformParams', () => {
  it('无 params → 默认 limit=200', () => {
    const p = validateTaskPlatformParams();
    expect(p.limit).toBe(200);
  });

  it('limit < 1 → clamp 到 1', () => {
    const p = validateTaskPlatformParams({ limit: 0 });
    expect(p.limit).toBe(1);
  });

  it('limit > 200 → clamp 到 200', () => {
    const p = validateTaskPlatformParams({ limit: 500 });
    expect(p.limit).toBe(200);
  });

  it('multi-status 保留', () => {
    const p = validateTaskPlatformParams({ status: ['running', 'pending'] });
    expect(p.status).toEqual(['running', 'pending']);
  });

  it('非法 status 过滤', () => {
    const p = validateTaskPlatformParams({ status: ['running', 'unknown' as never] });
    expect(p.status).toEqual(['running']);
  });

  it('moduleKind 透传', () => {
    const p = validateTaskPlatformParams({ moduleKind: 'model' });
    expect(p.moduleKind).toBe('model');
  });
});

describe('buildTaskPlatformUrl', () => {
  it('基础路径', () => {
    const url = buildTaskPlatformUrl('/tasks');
    expect(url).toContain('/api/task-platform/tasks');
  });

  it('query params 序列化', () => {
    const url = buildTaskPlatformUrl('/tasks', { limit: 10, moduleKind: 'model' });
    expect(url).toContain('limit=10');
    expect(url).toContain('moduleKind=model');
  });

  it('array params 多值 append', () => {
    const url = buildTaskPlatformUrl('/tasks', { status: ['running', 'pending'] });
    expect(url).toContain('status=running');
    expect(url).toContain('status=pending');
  });
});

describe('getTaskPlatformSseUrl', () => {
  it('SSE URL 包含 /stream', () => {
    const url = getTaskPlatformSseUrl();
    expect(url).toContain('/tasks/stream');
  });
});

describe('taskPlatformApi (mock 模式)', () => {
  beforeEach(() => {
    setUseMockApiTaskPlatform(true);
  });

  it('fetchTasks: 返回 mock tasks', async () => {
    const result = await taskPlatformApi.fetchTasks();
    expect(result.tasks.length).toBeGreaterThan(0);
    expect(result.total).toBe(result.tasks.length);
  });

  it('fetchTasks: moduleKind 过滤', async () => {
    const result = await taskPlatformApi.fetchTasks({ moduleKind: 'model' });
    for (const t of result.tasks) {
      expect(t.moduleKind).toBe('model');
    }
  });

  it('fetchTasks: status 过滤', async () => {
    const result = await taskPlatformApi.fetchTasks({ status: ['running'] });
    for (const t of result.tasks) {
      expect(t.status).toBe('running');
    }
  });

  it('cancelTask: 返回 cancelling 状态', async () => {
    const t = await taskPlatformApi.cancelTask('t1', 'task');
    expect(t.status).toBe('cancelling');
  });

  it('retryTask: 返回 pending 状态', async () => {
    const t = await taskPlatformApi.retryTask('t1', 'task');
    expect(t.status).toBe('pending');
  });

  it('pauseTask: 返回 paused 状态', async () => {
    const t = await taskPlatformApi.pauseTask('t1', 'task');
    expect(t.status).toBe('paused');
  });

  it('batchCancelByModule: 返回 succeeded + failed', async () => {
    const result = await taskPlatformApi.batchCancelByModule('model');
    expect(result.succeeded).toBeDefined();
    expect(result.failed).toBeDefined();
  });

  it('pauseAllByModule: 返回 paused + failed', async () => {
    const result = await taskPlatformApi.pauseAllByModule('diagnostic');
    expect(result.paused).toBeGreaterThanOrEqual(0);
    expect(result.failed).toBeGreaterThanOrEqual(0);
  });

  it('exportTaskReport: 返回 string', async () => {
    const result = await taskPlatformApi.exportTaskReport('task', 'json');
    expect(typeof result).toBe('string');
    expect(result).toContain('json');
  });

  it('clearModuleTasks: 返回 deleted 数', async () => {
    const result = await taskPlatformApi.clearModuleTasks('asset');
    expect(result.deleted).toBeGreaterThan(0);
  });
});
