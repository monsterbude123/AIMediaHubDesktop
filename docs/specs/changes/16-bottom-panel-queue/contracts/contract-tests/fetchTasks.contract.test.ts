/**
 * Contract Test: queueApi.fetchTasks
 *
 * 完整契约见: docs/specs/changes/16-bottom-panel-queue/contracts/api-contracts.md §1.2 + §4.1
 * 实施状态: 🛑 05-task-queue Accept 前不要求通过
 *
 * 验证点:
 *   - URL 路径 + 查询参数（status 多值、limit 范围）
 *   - 响应 200 解析为 FetchTasksResponse
 *   - 4xx/5xx 抛出 Error 含 message
 *   - 错误码映射（03-task-queue §11）
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { queueApi } from '@api-client/queue';

describe('queueApi.fetchTasks API Contract', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    global.fetch = fetchMock as any;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ── Happy Path ──

  it('fetchTasks: should return tasks array on 200 (happy path)', async () => {
    // given: GET /api/tasks 返回 200 + tasks 数组
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        tasks: [
          {
            id: 'task-001',
            name: '图生图',
            model: 'SD XL',
            status: 'running',
            priority: 'normal',
            progress: 50,
            createdAt: '2026-07-09T10:00:00.000Z',
          },
          {
            id: 'task-002',
            name: '文生图',
            model: 'DALL-E 3',
            status: 'pending',
            priority: 'high',
            progress: 0,
            createdAt: '2026-07-09T10:01:00.000Z',
          },
        ],
        total: 2,
        hasMore: false,
      }),
    });

    // when: fetchTasks()
    const result = await queueApi.fetchTasks();

    // then: 返回 FetchTasksResponse
    expect(result.tasks).toHaveLength(2);
    expect(result.total).toBe(2);
    expect(result.hasMore).toBe(false);
    expect(result.tasks[0].id).toBe('task-001');
    expect(result.tasks[0].status).toBe('running');
  });

  // ── Query Params ──

  it('fetchTasks: should pass status as multi-value query param', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ tasks: [], total: 0, hasMore: false }),
    });

    await queueApi.fetchTasks({ status: ['running', 'pending'], limit: 50 });

    // then: URL 包含 status=running&status=pending&limit=50
    const calledUrl = fetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toMatch(/\/api\/tasks/);
    expect(calledUrl).toContain('status=running');
    expect(calledUrl).toContain('status=pending');
    expect(calledUrl).toContain('limit=50');
  });

  it('fetchTasks: should default limit to 200 when not provided', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ tasks: [], total: 0, hasMore: false }),
    });

    await queueApi.fetchTasks({ status: ['running'] });

    const calledUrl = fetchMock.mock.calls[0][0] as string;
    expect(calledUrl).toContain('limit=200');
  });

  it('fetchTasks: should omit status param when empty array', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ tasks: [], total: 0, hasMore: false }),
    });

    await queueApi.fetchTasks({ status: [] });

    const calledUrl = fetchMock.mock.calls[0][0] as string;
    expect(calledUrl).not.toContain('status=');
  });

  // ── Error Handling ──

  it('fetchTasks: should throw Error on 500 with message', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 500,
      statusText: 'Internal Server Error',
      json: async () => ({ code: '500', message: 'DB connection lost' }),
    });

    await expect(queueApi.fetchTasks()).rejects.toThrow('DB connection lost');
  });

  it('fetchTasks: should throw Error on 400 (invalid status filter)', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 400,
      json: async () => ({ message: 'Invalid status: invalid' }),
    });

    await expect(
      queueApi.fetchTasks({ status: ['invalid'] as any })
    ).rejects.toThrow('Invalid status');
  });

  it('fetchTasks: should throw Error on 503 (service unavailable)', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 503,
      json: async () => ({ message: '任务服务暂时不可用' }),
    });

    await expect(queueApi.fetchTasks()).rejects.toThrow('不可用');
  });

  it('fetchTasks: should throw Error with statusText when body is invalid JSON', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 500,
      statusText: 'Internal Server Error',
      json: async () => { throw new Error('Invalid JSON'); },
    });

    await expect(queueApi.fetchTasks()).rejects.toThrow('Internal Server Error');
  });

  // ── Network Errors ──

  it('fetchTasks: should throw Error on network failure', async () => {
    fetchMock.mockRejectedValueOnce(new Error('Network Error'));

    await expect(queueApi.fetchTasks()).rejects.toThrow('Network Error');
  });
});
