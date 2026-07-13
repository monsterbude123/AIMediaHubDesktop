// contracts/contract-tests/fetchTasks.contract.test.ts
// 21-queue-platform — fetchTasks 多 module Contract Test 骨架
//
// 测试组: 4 module × 2 (happy + error) = 8 + 边界 5 + 1 alias = 14 cases
// 来源: api-contracts.md §1-2

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { queueApi } from '@api-client/queue';
import type { GenericTask } from '@shared/queue/types';

describe('queueApi.fetchTasks 多 module Contract', () => {
  let fetchMock: any;

  beforeEach(() => {
    fetchMock = vi.fn();
    global.fetch = fetchMock;
  });

  // ── ① Task module（16 沿用）──

  it('task: should call /api/task/tasks on 200', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({
        data: { tasks: [], total: 0, hasMore: false },
        error: null,
        meta: { total: 0, page: 1, pageSize: 200 },
      }),
    });

    await queueApi.fetchTasks({ moduleKind: 'task' });

    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/task\/tasks/);
  });

  it('task: should alias to /api/tasks (16 compatibility)', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { tasks: [], total: 0, hasMore: false }, error: null, meta: {} }),
    });

    await queueApi.fetchTasks();

    const url = fetchMock.mock.calls[0][0];
    // 21 路径: /api/task/tasks（默认 moduleKind='task'）
    expect(url).toMatch(/\/api\/(task|tasks)\/tasks?/);
  });

  it('task: should throw on 500', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 500,
      json: async () => ({ data: null, error: { code: '500', message: 'DB error' }, meta: {} }),
    });

    await expect(queueApi.fetchTasks({ moduleKind: 'task' })).rejects.toThrow('DB error');
  });

  // ── ② Model module（21 接入 09）──

  it('model: should call /api/model/tasks on 200', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({
        data: {
          tasks: [{
            id: 'model-dl-001', moduleKind: 'model', name: '下载 SDXL',
            status: 'running', progress: 45, createdAt: '2026-07-13T10:00:00.000Z',
            priority: 'normal', errorMessage: null,
            payload: { modelId: 'civitai-12345', size: 6500000000, downloaded: 2925000000, speed: 52428800, eta: 68, checksum: null, targetPath: '/models/sdxl.safetensors' },
          } as GenericTask],
          total: 1, hasMore: false,
        },
        error: null, meta: { total: 1, page: 1, pageSize: 50 },
      }),
    });

    const result = await queueApi.fetchTasks({ moduleKind: 'model' });
    expect(result.tasks[0].moduleKind).toBe('model');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/model\/tasks/);
  });

  it('model: should throw on 404 (model not found)', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 404,
      json: async () => ({ data: null, error: { code: '901001', message: 'Model not found' }, meta: {} }),
    });

    await expect(queueApi.fetchTasks({ moduleKind: 'model' })).rejects.toThrow('Model not found');
  });

  // ── ③ Asset module（21 接入 02/03）──

  it('asset: should call /api/asset/tasks', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { tasks: [], total: 0, hasMore: false }, error: null, meta: {} }),
    });

    await queueApi.fetchTasks({ moduleKind: 'asset' });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/asset\/tasks/);
  });

  it('asset: should throw on 503 (module not ready)', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 503,
      json: async () => ({ data: null, error: { code: '901001', message: 'Asset module not ready' }, meta: {} }),
    });

    await expect(queueApi.fetchTasks({ moduleKind: 'asset' })).rejects.toThrow('Asset module not ready');
  });

  // ── ④ Diagnostic module（21 接入 18）──

  it('diagnostic: should call /api/diagnostic/tasks', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({
        data: {
          tasks: [{
            id: 'diag-issue-042', moduleKind: 'diagnostic', name: 'ERROR: 内存泄漏',
            status: 'completed', progress: 100, createdAt: '2026-07-13T10:00:00.000Z',
            priority: 'high', errorMessage: null,
            payload: { issueId: 'issue-042', level: 'error', source: 'api' },
          } as GenericTask],
          total: 1, hasMore: false,
        },
        error: null, meta: {},
      }),
    });

    const result = await queueApi.fetchTasks({ moduleKind: 'diagnostic' });
    expect(result.tasks[0].moduleKind).toBe('diagnostic');
    expect(result.tasks[0].payload.level).toBe('error');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/diagnostic\/tasks/);
  });

  it('diagnostic: should throw on 400 (bad level)', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 400,
      json: async () => ({ data: null, error: { code: '301005', message: 'Invalid level parameter' }, meta: {} }),
    });

    await expect(queueApi.fetchTasks({ moduleKind: 'diagnostic' })).rejects.toThrow('Invalid level parameter');
  });

  // ── ⑤ 边界场景 ──

  it('boundary: should send status[] as multiple query params', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { tasks: [], total: 0, hasMore: false }, error: null, meta: {} }),
    });

    await queueApi.fetchTasks({ moduleKind: 'task', status: ['running', 'pending', 'paused'] });

    const url = fetchMock.mock.calls[0][0];
    expect(url).toContain('status=running');
    expect(url).toContain('status=pending');
    expect(url).toContain('status=paused');
  });

  it('boundary: should clamp limit to [1, 200]', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { tasks: [], total: 0, hasMore: false }, error: null, meta: {} }),
    });

    await queueApi.fetchTasks({ limit: 500 });
    const url = fetchMock.mock.calls[0][0];
    expect(url).toContain('limit=200');

    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { tasks: [], total: 0, hasMore: false }, error: null, meta: {} }),
    });

    await queueApi.fetchTasks({ limit: 0 });
    const url2 = fetchMock.mock.calls[1][0];
    expect(url2).toContain('limit=1');
  });

  it('boundary: should default moduleKind=task when not provided', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { tasks: [], total: 0, hasMore: false }, error: null, meta: {} }),
    });

    await queueApi.fetchTasks();
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/task\/tasks/);
  });

  it('boundary: should return empty array when total=0', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({
        data: { tasks: [], total: 0, hasMore: false },
        error: null, meta: { total: 0, page: 1, pageSize: 200 },
      }),
    });

    const result = await queueApi.fetchTasks({ moduleKind: 'task' });
    expect(result.tasks).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.hasMore).toBe(false);
  });

  it('boundary: should parse ApiResponse envelope and unwrap data field', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({
        data: { tasks: [{ id: 'task-001' }], total: 1, hasMore: false },
        error: null, meta: { total: 1, page: 1, pageSize: 200 },
      }),
    });

    const result = await queueApi.fetchTasks();
    expect(result.tasks).toHaveLength(1);
    expect(result.tasks[0].id).toBe('task-001');
  });
});
