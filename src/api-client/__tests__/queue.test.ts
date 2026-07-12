// src/api-client/__tests__/queue.test.ts
// 16-bottom-panel-queue: queueApi 客户端单元测试
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/api-contracts.md §3
// M2-T1 [CONTRACT_TEST] — 8+ 用例覆盖 mock + real 路径

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  queueApi,
  validateFetchParams,
  batchPauseWithFallback,
  setUseMockApi,
  isUsingMockApi,
  getQueueSseUrl,
} from '../queue';

describe('validateFetchParams', () => {
  it('undefined: 默认 limit=200', () => {
    expect(validateFetchParams(undefined)).toEqual({ limit: 200 });
  });

  it('空对象: 默认 limit=200', () => {
    expect(validateFetchParams({})).toEqual({ limit: 200 });
  });

  it('合法 status: 保留', () => {
    expect(validateFetchParams({ status: ['running', 'pending'] })).toEqual({
      status: ['running', 'pending'],
      limit: 200,
    });
  });

  it('非法 status: 过滤掉 (整个 status 字段若全非法则丢弃)', () => {
    const result = validateFetchParams({ status: ['invalid', 'foo'] as never });
    expect(result.status).toBeUndefined();
    expect(result.limit).toBe(200);
  });

  it('部分非法 status: 仅保留合法值', () => {
    const result = validateFetchParams({ status: ['running', 'invalid', 'pending'] as never });
    expect(result.status).toEqual(['running', 'pending']);
  });

  it('limit 钳制: < 1 → 1, > 200 → 200', () => {
    expect(validateFetchParams({ limit: 0 }).limit).toBe(1);
    expect(validateFetchParams({ limit: -5 }).limit).toBe(1);
    expect(validateFetchParams({ limit: 500 }).limit).toBe(200);
  });

  it('limit 向下取整: 50.7 → 50', () => {
    expect(validateFetchParams({ limit: 50.7 }).limit).toBe(50);
  });
});

describe('queueApi.fetchTasks (mock 模式)', () => {
  beforeEach(() => {
    setUseMockApi(true);
  });

  it('返回 tasks 数组 + total + hasMore', async () => {
    const res = await queueApi.fetchTasks();
    expect(Array.isArray(res.tasks)).toBe(true);
    expect(typeof res.total).toBe('number');
    expect(typeof res.hasMore).toBe('boolean');
  });

  it('无参数: 默认 limit=200 (mock 内部用 MOCK_DEFAULT_STATUSES 填充)', async () => {
    const res = await queueApi.fetchTasks();
    expect(res.tasks.length).toBeGreaterThan(0);
    expect(res.tasks.length).toBeLessThanOrEqual(200);
  });

  it('status 过滤: 仅返回指定状态的任务', async () => {
    const res = await queueApi.fetchTasks({ status: ['running', 'pending'] });
    for (const t of res.tasks) {
      expect(['running', 'pending']).toContain(t.status);
    }
  });

  it('limit 生效: 限制返回数量', async () => {
    const res = await queueApi.fetchTasks({ limit: 3 });
    expect(res.tasks.length).toBeLessThanOrEqual(3);
  });

  it('非法 status 过滤: 全部非法 → status 字段被丢弃, 返回全部', async () => {
    const res = await queueApi.fetchTasks({ status: ['invalid'] as never });
    expect(res.tasks.length).toBeGreaterThan(0);
  });
});

describe('queueApi.cancelTask / retryTask / pauseTask (mock 模式)', () => {
  beforeEach(() => {
    setUseMockApi(true);
  });

  it('cancelTask: 返回 status=cancelling 的 Task', async () => {
    const task = await queueApi.cancelTask('task-008');
    expect(task.id).toBe('task-008');
    expect(task.status).toBe('cancelling');
  });

  it('retryTask: 返回 status=pending 的 Task', async () => {
    const task = await queueApi.retryTask('task-005');
    expect(task.id).toBe('task-005');
    expect(task.status).toBe('pending');
  });

  it('pauseTask: 返回 status=paused 的 Task', async () => {
    const task = await queueApi.pauseTask('task-001');
    expect(task.id).toBe('task-001');
    expect(task.status).toBe('paused');
  });
});

describe('queueApi.batchPause (mock 模式)', () => {
  beforeEach(() => {
    setUseMockApi(true);
  });

  it('空数组: throws', async () => {
    await expect(queueApi.batchPause([])).rejects.toThrow('empty');
  });

  it('返回 succeeded/failed 分组 (mock: 偶数下标成功)', async () => {
    const res = await queueApi.batchPause(['t1', 't2', 't3', 't4']);
    expect(res.succeeded).toEqual(['t1', 't3']);
    expect(res.failed.length).toBe(2);
    expect(res.failed[0].id).toBe('t2');
  });
});

describe('queueApi.deleteCompleted / getTask (mock 模式)', () => {
  beforeEach(() => {
    setUseMockApi(true);
  });

  it('deleteCompleted: 返回 deleted 数字', async () => {
    const res = await queueApi.deleteCompleted();
    expect(typeof res.deleted).toBe('number');
  });

  it('getTask: 返回完整 Task 对象', async () => {
    const task = await queueApi.getTask('task-001');
    expect(task.id).toBe('task-001');
    expect(task.status).toBeDefined();
  });
});

describe('queueApi.fetchTasks (real 模式 + fetch mock)', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    setUseMockApi(false);
    fetchMock = vi.fn();
    global.fetch = fetchMock as never;
  });

  afterEach(() => {
    setUseMockApi(true);
    vi.restoreAllMocks();
  });

  it('happy path: 返回 FetchTasksResponse', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        tasks: [
          { id: 'task-008', name: '...', status: 'running', progress: 78, priority: 'normal', createdAt: '2026-07-09T21:50:00.000Z' },
        ],
        total: 1,
        hasMore: false,
      }),
    });
    const res = await queueApi.fetchTasks();
    expect(res.tasks).toHaveLength(1);
    expect(res.tasks[0].id).toBe('task-008');
  });

  it('500 错误: 抛出 Error 含 message', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({ message: 'Internal Server Error' }),
    });
    await expect(queueApi.fetchTasks()).rejects.toThrow('Internal Server Error');
  });

  it('400 错误: 抛出 Error 含 message', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ message: 'Invalid status' }),
    });
    await expect(queueApi.fetchTasks({ status: ['invalid'] as never })).rejects.toThrow(
      'Invalid status',
    );
  });

  it('status 多值: URL 含多个 status= 参数', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ tasks: [], total: 0, hasMore: false }),
    });
    await queueApi.fetchTasks({ status: ['running', 'pending'], limit: 50 });
    const calledUrl = fetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('status=running');
    expect(calledUrl).toContain('status=pending');
    expect(calledUrl).toContain('limit=50');
  });
});

describe('queueApi.cancelTask (real 模式)', () => {
  beforeEach(() => {
    setUseMockApi(false);
    global.fetch = vi.fn() as never;
  });

  afterEach(() => {
    setUseMockApi(true);
    vi.restoreAllMocks();
  });

  it('POST /api/tasks/{id}/cancel + 返回 Task with status=cancelling', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 'task-008', status: 'cancelling', name: '...', model: '...', priority: 'normal', progress: 50, createdAt: '...' }),
    });
    const task = await queueApi.cancelTask('task-008');
    expect(task.status).toBe('cancelling');
    const calledUrl = (fetch as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(calledUrl).toContain('/tasks/task-008/cancel');
    expect((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].method).toBe('POST');
  });

  it('404: throws "任务不存在"', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ message: '任务不存在' }),
    });
    await expect(queueApi.cancelTask('task-999')).rejects.toThrow('任务不存在');
  });

  it('409: throws 含终态信息', async () => {
    (fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({ message: '任务已终态，无法取消' }),
    });
    await expect(queueApi.cancelTask('task-005')).rejects.toThrow('无法取消');
  });
});

describe('batchPauseWithFallback', () => {
  beforeEach(() => {
    setUseMockApi(true);
  });

  it('mock 模式: batch 端点成功, 直接返回结果', async () => {
    const res = await batchPauseWithFallback(['t1', 't2']);
    expect(res.succeeded.length + res.failed.length).toBe(2);
  });

  it('real 模式 batch 端点失败: fallback 到单任务循环', async () => {
    setUseMockApi(false);
    const fetchMock = vi.fn();
    // batch 端点 5xx
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({ message: 'batch endpoint not implemented' }),
    });
    // 单任务 pause 端点 200
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 't1', status: 'paused' }),
    });
    // 单任务 pause 端点 200
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 't2', status: 'paused' }),
    });
    global.fetch = fetchMock as never;
    const res = await batchPauseWithFallback(['t1', 't2']);
    expect(res.succeeded).toEqual(['t1', 't2']);
    expect(res.failed).toEqual([]);
    setUseMockApi(true);
  });

  it('空数组: throws', async () => {
    await expect(batchPauseWithFallback([])).rejects.toThrow('empty');
  });
});

describe('setUseMockApi / isUsingMockApi', () => {
  beforeEach(() => {
    setUseMockApi(true);
  });

  it('默认: isUsingMockApi === true', () => {
    expect(isUsingMockApi()).toBe(true);
  });

  it('setUseMockApi(false): isUsingMockApi === false', () => {
    setUseMockApi(false);
    expect(isUsingMockApi()).toBe(false);
  });
});

describe('getQueueSseUrl', () => {
  it('返回 SSE 端点 URL', () => {
    const url = getQueueSseUrl();
    expect(url).toContain('/tasks/stream');
  });
});
