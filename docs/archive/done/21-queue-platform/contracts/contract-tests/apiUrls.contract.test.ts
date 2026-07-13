// contracts/contract-tests/apiUrls.contract.test.ts
// 21-queue-platform — API URL 路径 Contract Test 骨架
//
// 测试组: 5 端点 URL 路径 × 4 module = 20 + 1 alias + 3 跨 module 批量 + 3 错误响应 = 27 cases
// 来源: api-contracts.md §1.1

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { queueApi } from '@api-client/queue';

describe('queueApi URL 路径 Contract (5 端点 × 4 module)', () => {
  let fetchMock: any;

  beforeEach(() => {
    fetchMock = vi.fn();
    global.fetch = fetchMock;
  });

  // ── ① fetchTasks URL 路径（4 module）──

  const successResponse = () => ({
    ok: true, status: 200,
    json: async () => ({
      data: { tasks: [], total: 0, hasMore: false },
      error: null,
      meta: { total: 0, page: 1, pageSize: 200 },
    }),
  });

  it('fetchTasks: should call /api/task/tasks for task module', async () => {
    fetchMock.mockResolvedValueOnce(successResponse());
    await queueApi.fetchTasks({ moduleKind: 'task' });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/task/tasks?moduleKind=task&limit=200');
  });

  it('fetchTasks: should call /api/model/tasks for model module', async () => {
    fetchMock.mockResolvedValueOnce(successResponse());
    await queueApi.fetchTasks({ moduleKind: 'model' });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/model\/tasks\?/);
  });

  it('fetchTasks: should call /api/asset/tasks for asset module', async () => {
    fetchMock.mockResolvedValueOnce(successResponse());
    await queueApi.fetchTasks({ moduleKind: 'asset' });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/asset\/tasks\?/);
  });

  it('fetchTasks: should call /api/diagnostic/tasks for diagnostic module', async () => {
    fetchMock.mockResolvedValueOnce(successResponse());
    await queueApi.fetchTasks({ moduleKind: 'diagnostic' });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/diagnostic\/tasks\?/);
  });

  // ── ② cancelTask URL 路径（4 module）──

  it('cancelTask: should call /api/task/tasks/{id}/cancel', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { id: 'task-001', status: 'cancelling' }, error: null, meta: {} }),
    });
    await queueApi.cancelTask('task-001');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/task/tasks/task-001/cancel');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
  });

  it('cancelTask: should call /api/model/tasks/{id}/cancel', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { id: 'model-001', status: 'cancelling' }, error: null, meta: {} }),
    });
    await queueApi.cancelTask('model-001');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/model\/tasks\/model-001\/cancel/);
  });

  it('cancelTask: should call /api/asset/tasks/{id}/cancel', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { id: 'asset-001', status: 'cancelling' }, error: null, meta: {} }),
    });
    await queueApi.cancelTask('asset-001');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/asset\/tasks\/asset-001\/cancel/);
  });

  it('cancelTask: should call /api/diagnostic/tasks/{id}/cancel', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { id: 'diag-001', status: 'cancelling' }, error: null, meta: {} }),
    });
    await queueApi.cancelTask('diag-001');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/diagnostic\/tasks\/diag-001\/cancel/);
  });

  // ── ③ retryTask URL 路径（4 module）──

  it('retryTask: should call /api/task/tasks/{id}/retry', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { id: 'task-001', status: 'pending' }, error: null, meta: {} }),
    });
    await queueApi.retryTask('task-001');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/task/tasks/task-001/retry');
  });

  it('retryTask: should call /api/model/tasks/{id}/retry', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { id: 'model-001', status: 'pending' }, error: null, meta: {} }),
    });
    await queueApi.retryTask('model-001');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/model\/tasks\/model-001\/retry/);
  });

  it('retryTask: should call /api/asset/tasks/{id}/retry', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { id: 'asset-001', status: 'pending' }, error: null, meta: {} }),
    });
    await queueApi.retryTask('asset-001');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/asset\/tasks\/asset-001\/retry/);
  });

  it('retryTask: should call /api/diagnostic/tasks/{id}/retry', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { id: 'diag-001', status: 'pending' }, error: null, meta: {} }),
    });
    await queueApi.retryTask('diag-001');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/diagnostic\/tasks\/diag-001\/retry/);
  });

  // ── ④ pauseTask URL 路径（4 module）──

  it('pauseTask: should call /api/task/tasks/{id}/pause', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { id: 'task-001', status: 'paused' }, error: null, meta: {} }),
    });
    await queueApi.pauseTask('task-001');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/task/tasks/task-001/pause');
  });

  it('pauseTask: should call /api/model/tasks/{id}/pause', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { id: 'model-001', status: 'paused' }, error: null, meta: {} }),
    });
    await queueApi.pauseTask('model-001');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/model\/tasks\/model-001\/pause/);
  });

  it('pauseTask: should call /api/asset/tasks/{id}/pause', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { id: 'asset-001', status: 'paused' }, error: null, meta: {} }),
    });
    await queueApi.pauseTask('asset-001');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/asset\/tasks\/asset-001\/pause/);
  });

  it('pauseTask: should call /api/diagnostic/tasks/{id}/pause', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { id: 'diag-001', status: 'paused' }, error: null, meta: {} }),
    });
    await queueApi.pauseTask('diag-001');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/diagnostic\/tasks\/diag-001\/pause/);
  });

  // ── ⑤ deleteCompleted URL 路径（4 module）──

  it('deleteCompleted: should call /api/task/tasks/completed', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { deleted: 5 }, error: null, meta: {} }),
    });
    await queueApi.deleteCompleted('task');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/task/tasks/completed');
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('deleteCompleted: should call /api/model/tasks/completed', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { deleted: 3 }, error: null, meta: {} }),
    });
    await queueApi.deleteCompleted('model');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/model/tasks/completed');
  });

  it('deleteCompleted: should call /api/asset/tasks/completed', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { deleted: 0 }, error: null, meta: {} }),
    });
    await queueApi.deleteCompleted('asset');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/asset/tasks/completed');
  });

  it('deleteCompleted: should call /api/diagnostic/tasks/completed', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { deleted: 12 }, error: null, meta: {} }),
    });
    await queueApi.deleteCompleted('diagnostic');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/diagnostic/tasks/completed');
  });

  // ── ⑥ 16 alias 兼容 (1 case) ──

  it('alias: /api/tasks/* 兼容 /api/task/tasks/*', async () => {
    // 21 客户端内部：未指定 moduleKind 时默认 'task'，使用 21 新路径
    fetchMock.mockResolvedValueOnce(successResponse());
    await queueApi.fetchTasks();
    const url = fetchMock.mock.calls[0][0];
    expect(url).toMatch(/\/api\/(task|tasks)\/tasks?/);
  });

  // ── ⑦ 跨 module 批量操作 URL ──

  it('batchCancelByModule: should call /api/{kind}/tasks/batch/cancel', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { succeeded: ['m1', 'm2'], failed: [] }, error: null, meta: {} }),
    });
    await queueApi.batchCancelByModule('model');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/model\/tasks\/batch\/cancel/);
  });

  it('pauseAllByModule: should call /api/{kind}/tasks/batch/pause', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { paused: 3, failed: 0 }, error: null, meta: {} }),
    });
    await queueApi.pauseAllByModule('asset');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/asset\/tasks\/batch\/pause/);
  });

  it('exportTaskReport: should call /api/{kind}/tasks/export?format=json', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { url: 'blob:...' }, error: null, meta: {} }),
    });
    await queueApi.exportTaskReport('diagnostic', 'json');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/diagnostic\/tasks\/export\?format=json/);
  });

  it('exportTaskReport: should call /api/{kind}/tasks/export?format=csv', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { url: 'blob:...' }, error: null, meta: {} }),
    });
    await queueApi.exportTaskReport('task', 'csv');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/task\/tasks\/export\?format=csv/);
  });

  // ── ⑧ 错误响应路径 ──

  it('should return error message from ApiResponse envelope', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 404,
      json: async () => ({ data: null, error: { code: '301001', message: 'Task not found' }, meta: {} }),
    });
    await expect(queueApi.cancelTask('non-existent')).rejects.toThrow('Task not found');
  });

  it('should return error message from 5xx response', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 500,
      json: async () => ({ data: null, error: { code: '500', message: 'DB connection lost' }, meta: {} }),
    });
    await expect(queueApi.fetchTasks({ moduleKind: 'task' })).rejects.toThrow('DB connection lost');
  });
});
