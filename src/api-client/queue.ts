// src/api-client/queue.ts
// 16-bottom-panel-queue: 任务队列 API 客户端
// Authority: docs/specs/changes/16-bottom-panel-queue/contracts/api-contracts.md
// 模式: mock-first (05 未 Accept 前) → real (05 Accept 后切换)
// 路径: src/api-client/queue.ts (与 logsApi/diagnosticsApi 同级)

import type { Task, TaskStatus } from '@shared/types/task';
import { isValidTaskStatus, isValidProgress } from '@shared/validators/task';
import { ApiRequestError } from '@shared/types/common';
import { apiClient } from '@shared/api-client';

// ============================================================================
// 类型定义
// ============================================================================

export interface FetchTasksParams {
  status?: TaskStatus[];
  limit?: number;
}

export interface FetchTasksResponse {
  tasks: Task[];
  total: number;
  hasMore: boolean;
}

export interface BatchPauseFailure {
  id: string;
  code: string;
  message: string;
}

export interface BatchPauseResponse {
  succeeded: string[];
  failed: BatchPauseFailure[];
}

// ============================================================================
// 路径常量 (与 api-contracts.md §1 假设对齐: /api/tasks, 实际可能为 /api/v1/aigc/tasks)
// ============================================================================

/** 05 实际路径确定后, 只需修改这一处 */
const QUEUE_API_BASE =
  typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.host}/api`
    : '/api';

function buildUrl(path: string, params?: Record<string, string | number | undefined>): string {
  const base = QUEUE_API_BASE.replace(/\/$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  let url = `${base}${cleanPath}`;
  if (params) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value));
      }
    }
    const qs = searchParams.toString();
    if (qs) url += `?${qs}`;
  }
  return url;
}

// ============================================================================
// 限流常量
// ============================================================================

const DEFAULT_LIMIT = 200;
const MIN_LIMIT = 1;
const MAX_LIMIT = 200;
const BATCH_MAX = 100;
const PROGRESS_FETCH_TIMEOUT_MS = 30_000;

// ============================================================================
// 参数校验 (validation-rules §6)
// ============================================================================

/** 校验并 clamp fetchTasks 参数 */
export function validateFetchParams(params?: FetchTasksParams): FetchTasksParams {
  if (!params) return { limit: DEFAULT_LIMIT };
  const result: FetchTasksParams = { limit: DEFAULT_LIMIT };

  if (params.status) {
    const validStatuses = params.status.filter(isValidTaskStatus);
    if (validStatuses.length > 0) {
      result.status = validStatuses;
    }
  }
  if (params.limit !== undefined) {
    const n = Math.floor(params.limit);
    result.limit = Math.max(MIN_LIMIT, Math.min(MAX_LIMIT, n));
  }
  return result;
}

// ============================================================================
// 错误辅助函数
// ============================================================================

function buildErrorResponse(status: number, fallback: string): Error {
  // 复用 apiClient.request 的错误处理语义: 抛出 Error 含后端 message
  return new Error(fallback || `HTTP ${status}`);
}

async function safeReadErrorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string; error?: { message?: string } };
    return body.error?.message ?? body.message ?? `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

// ============================================================================
// Mock 数据生成 (仅 mock-first 模式; 05 Accept 后自动切换至真实端点)
// ============================================================================

const MOCK_TASK_NAMES = [
  '图生图 · gen_01.png → AI 增强放大',
  '风格迁移 · gen_05 → 动漫风格',
  'AI 修复 · old_photo.jpg → 4K 上采样',
  'SD XL 创作 · prompt_v3 → 1024x1024',
  '批量打标 · folder_07/ 8 张图',
];

const MOCK_MODELS = ['SD XL', 'SD Turbo', 'ComfyUI', 'Gemini 2.0'];

function makeMockTask(id: string, status: TaskStatus, offsetMinutes = 0): Task {
  const createdAt = new Date(Date.now() - offsetMinutes * 60_000).toISOString();
  const name = MOCK_TASK_NAMES[Math.floor(Math.random() * MOCK_TASK_NAMES.length)];
  const model = MOCK_MODELS[Math.floor(Math.random() * MOCK_MODELS.length)];
  const progress =
    status === 'pending' ? 0 : status === 'completed' ? 100 : Math.floor(Math.random() * 100);
  const base: Task = {
    id,
    name,
    model,
    status,
    priority: status === 'failed' ? 'high' : 'normal',
    progress,
    createdAt,
  };
  if (status === 'running' || status === 'completed' || status === 'failed' || status === 'paused') {
    base.startedAt = new Date(Date.now() - offsetMinutes * 30_000).toISOString();
  }
  if (status === 'completed' || status === 'failed' || status === 'cancelled') {
    base.completedAt = new Date(Date.now() - offsetMinutes * 15_000).toISOString();
  }
  if (status === 'failed') {
    base.errorMessage = 'OOM: VRAM exceeded (8GB)';
  }
  if (status === 'completed') {
    base.resultAssetId = `asset-${id}`;
  }
  if (status === 'pending') {
    base.queuePosition = Math.floor(Math.random() * 5) + 1;
  }
  return base;
}

function generateMockTasks(count: number, statuses: TaskStatus[]): Task[] {
  const tasks: Task[] = [];
  for (let i = 0; i < count; i++) {
    const status = statuses[i % statuses.length] ?? 'pending';
    tasks.push(makeMockTask(`mock-${i + 1}`, status, i * 3));
  }
  return tasks;
}

// ============================================================================
// 真实 API 客户端 (05 Accept 后启用)
// ============================================================================

async function realFetchTasks(params?: FetchTasksParams): Promise<FetchTasksResponse> {
  const validated = validateFetchParams(params);
  const query: Record<string, string | number | undefined> = {
    limit: validated.limit,
  };
  if (validated.status && validated.status.length > 0) {
    // 多值参数需要使用 URLSearchParams.append 序列化, 但 apiClient.get 用对象
    // 这里改用 fetch 直传 query string (与 logsApi.getLogs 同模式)
  }
  const base = QUEUE_API_BASE.replace(/\/$/, '');
  const search = new URLSearchParams();
  if (validated.status) {
    for (const s of validated.status) {
      search.append('status', s);
    }
  }
  if (validated.limit !== undefined) {
    search.set('limit', String(validated.limit));
  }
  const url = `${base}/tasks?${search.toString()}`;
  const res = await fetch(url, { method: 'GET' });
  if (!res.ok) {
    const msg = await safeReadErrorMessage(res);
    throw new Error(msg);
  }
  return (await res.json()) as FetchTasksResponse;
}

async function realCancelTask(id: string): Promise<Task> {
  const base = QUEUE_API_BASE.replace(/\/$/, '');
  const res = await fetch(`${base}/tasks/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
  if (!res.ok) {
    const msg = await safeReadErrorMessage(res);
    throw new Error(msg);
  }
  return (await res.json()) as Task;
}

async function realRetryTask(id: string): Promise<Task> {
  const base = QUEUE_API_BASE.replace(/\/$/, '');
  const res = await fetch(`${base}/tasks/${encodeURIComponent(id)}/retry`, { method: 'POST' });
  if (!res.ok) {
    const msg = await safeReadErrorMessage(res);
    throw new Error(msg);
  }
  return (await res.json()) as Task;
}

async function realPauseTask(id: string): Promise<Task> {
  const base = QUEUE_API_BASE.replace(/\/$/, '');
  const res = await fetch(`${base}/tasks/${encodeURIComponent(id)}/pause`, { method: 'POST' });
  if (!res.ok) {
    const msg = await safeReadErrorMessage(res);
    throw new Error(msg);
  }
  return (await res.json()) as Task;
}

async function realBatchPause(taskIds: string[]): Promise<BatchPauseResponse> {
  if (taskIds.length === 0) {
    throw new Error('taskIds must not be empty');
  }
  if (taskIds.length > BATCH_MAX) {
    throw new Error(`taskIds exceeds ${BATCH_MAX}`);
  }
  const base = QUEUE_API_BASE.replace(/\/$/, '');
  const res = await fetch(`${base}/tasks/batch/pause`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ taskIds }),
  });
  if (!res.ok) {
    const msg = await safeReadErrorMessage(res);
    throw new Error(msg);
  }
  return (await res.json()) as BatchPauseResponse;
}

async function realDeleteCompleted(): Promise<{ deleted: number }> {
  const base = QUEUE_API_BASE.replace(/\/$/, '');
  const res = await fetch(`${base}/tasks/completed`, { method: 'DELETE' });
  if (!res.ok) {
    const msg = await safeReadErrorMessage(res);
    throw new Error(msg);
  }
  return (await res.json()) as { deleted: number };
}

async function realGetTask(id: string): Promise<Task> {
  const base = QUEUE_API_BASE.replace(/\/$/, '');
  const res = await fetch(`${base}/tasks/${encodeURIComponent(id)}`, { method: 'GET' });
  if (!res.ok) {
    const msg = await safeReadErrorMessage(res);
    throw new Error(msg);
  }
  return (await res.json()) as Task;
}

// ============================================================================
// Mock 实现 (默认, 用于 05 未 Accept 阶段)
// ============================================================================

const MOCK_DEFAULT_STATUSES: TaskStatus[] = [
  'running',
  'pending',
  'completed',
  'failed',
  'paused',
];

async function mockFetchTasks(params?: FetchTasksParams): Promise<FetchTasksResponse> {
  // 模拟 200ms 网络延迟
  await new Promise((resolve) => setTimeout(resolve, 200));
  const validated = validateFetchParams(params);
  const filterStatuses = validated.status && validated.status.length > 0
    ? validated.status
    : MOCK_DEFAULT_STATUSES;
  const allTasks = generateMockTasks(15, filterStatuses);
  // 应用 status 过滤
  const filtered = validated.status && validated.status.length > 0
    ? allTasks.filter((t) => validated.status!.includes(t.status))
    : allTasks;
  // 应用 limit
  const limited = filtered.slice(0, validated.limit ?? DEFAULT_LIMIT);
  return {
    tasks: limited,
    total: limited.length,
    hasMore: filtered.length > limited.length,
  };
}

async function mockCancelTask(id: string): Promise<Task> {
  await new Promise((resolve) => setTimeout(resolve, 150));
  return {
    ...makeMockTask(id, 'cancelling'),
    id,
  };
}

async function mockRetryTask(id: string): Promise<Task> {
  await new Promise((resolve) => setTimeout(resolve, 150));
  return {
    ...makeMockTask(id, 'pending'),
    id,
  };
}

async function mockPauseTask(id: string): Promise<Task> {
  await new Promise((resolve) => setTimeout(resolve, 150));
  return {
    ...makeMockTask(id, 'paused'),
    id,
  };
}

async function mockBatchPause(taskIds: string[]): Promise<BatchPauseResponse> {
  await new Promise((resolve) => setTimeout(resolve, 250));
  if (taskIds.length === 0) {
    throw new Error('taskIds must not be empty');
  }
  // Mock: 偶数下标成功, 奇数下标失败
  const succeeded: string[] = [];
  const failed: BatchPauseFailure[] = [];
  taskIds.forEach((id, idx) => {
    if (idx % 2 === 0) {
      succeeded.push(id);
    } else {
      failed.push({ id, code: '301002', message: '任务已终态' });
    }
  });
  return { succeeded, failed };
}

async function mockDeleteCompleted(): Promise<{ deleted: number }> {
  await new Promise((resolve) => setTimeout(resolve, 150));
  return { deleted: 3 };
}

async function mockGetTask(id: string): Promise<Task> {
  await new Promise((resolve) => setTimeout(resolve, 100));
  return makeMockTask(id, 'completed');
}

// ============================================================================
// 模式切换 (mock-first 模式由环境变量控制; 05 Accept 后切换至真实端点)
// ============================================================================

/**
 * 读取 vite 注入的全局变量, 决定使用 mock 还是真实 API
 * 默认: mock-first (05 未 Accept)
 * 切换: 在 main.tsx 中 setUseMockApi(false) 启用真实 API
 */
let USE_MOCK_API = true;
export function setUseMockApi(useMock: boolean): void {
  USE_MOCK_API = useMock;
}
export function isUsingMockApi(): boolean {
  return USE_MOCK_API;
}

// ============================================================================
// 公开 API 客户端
// ============================================================================

export const queueApi = {
  fetchTasks: (params?: FetchTasksParams): Promise<FetchTasksResponse> =>
    USE_MOCK_API ? mockFetchTasks(params) : realFetchTasks(params),

  cancelTask: (id: string): Promise<Task> =>
    USE_MOCK_API ? mockCancelTask(id) : realCancelTask(id),

  retryTask: (id: string): Promise<Task> =>
    USE_MOCK_API ? mockRetryTask(id) : realRetryTask(id),

  pauseTask: (id: string): Promise<Task> =>
    USE_MOCK_API ? mockPauseTask(id) : realPauseTask(id),

  batchPause: (taskIds: string[]): Promise<BatchPauseResponse> =>
    USE_MOCK_API ? mockBatchPause(taskIds) : realBatchPause(taskIds),

  deleteCompleted: (): Promise<{ deleted: number }> =>
    USE_MOCK_API ? mockDeleteCompleted() : realDeleteCompleted(),

  getTask: (id: string): Promise<Task> =>
    USE_MOCK_API ? mockGetTask(id) : realGetTask(id),
};

// ============================================================================
// 批量暂停 fallback (05 不实现批量端点时, 循环单任务)
// ============================================================================

/**
 * 批量暂停 — 优先 batch 端点, 失败时 fallback 到单任务循环
 * @param taskIds 任务 ID 列表
 * @returns 成功/失败分组
 */
export async function batchPauseWithFallback(
  taskIds: string[],
): Promise<BatchPauseResponse> {
  if (taskIds.length === 0) {
    throw new Error('taskIds must not be empty');
  }
  try {
    return await queueApi.batchPause(taskIds);
  } catch (err) {
    // batch 端点失败 → fallback 单任务循环
    const succeeded: string[] = [];
    const failed: BatchPauseFailure[] = [];
    for (const id of taskIds) {
      try {
        await queueApi.pauseTask(id);
        succeeded.push(id);
      } catch (e) {
        failed.push({
          id,
          code: '301004',
          message: e instanceof Error ? e.message : 'pause failed',
        });
      }
    }
    return { succeeded, failed };
  }
}

// ============================================================================
// SSE 端点 URL
// ============================================================================

export function getQueueSseUrl(): string {
  return buildUrl('/tasks/stream');
}

// ============================================================================
// ApiRequestError re-export (供 store/hook 使用统一错误类型)
// ============================================================================

export { ApiRequestError };
