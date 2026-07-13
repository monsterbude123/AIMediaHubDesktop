// src/api-client/taskPlatform.ts
// 21-queue-platform: 任务平台 API 客户端（5 端点 × 4 module + 3 跨 module 批量 + export）
// Authority: docs/specs/changes/21-queue-platform/contracts/api-contracts.md
// 模式: mock-first (05/09/18 未 Accept 前) → real (Accept 后切换)

import type { GenericTask, TaskKind } from '@shared/queue/types';
import type {
  TaskPlatformFetchParams,
  TaskPlatformFetchResult,
  BatchOperationResult,
  BatchPauseAllResult,
} from '@shared/queue/storeTypes';
import { sanitizeGenericTask } from '@shared/queue/validators';
import type { TaskStatus } from '@shared/types/task';
import { isValidTaskStatus } from '@shared/validators/task';

// ============================================================================
// 路径常量
// ============================================================================

/** 21 API base path */
const TASK_PLATFORM_API_BASE =
  typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.host}/api/task-platform`
    : '/api/task-platform';

const DEFAULT_LIMIT = 200;
const MIN_LIMIT = 1;
const MAX_LIMIT = 200;
const BATCH_MAX = 100;

function buildUrl(path: string, params?: Record<string, string | string[] | number | undefined>): string {
  const base = TASK_PLATFORM_API_BASE.replace(/\/$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  let url = `${base}${cleanPath}`;
  if (params) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) {
        for (const v of value) searchParams.append(key, String(v));
      } else {
        searchParams.append(key, String(value));
      }
    }
    const qs = searchParams.toString();
    if (qs) url += `?${qs}`;
  }
  return url;
}

// ============================================================================
// 参数校验
// ============================================================================

/** 校验并 clamp fetchParams */
export function validateTaskPlatformParams(params?: TaskPlatformFetchParams): TaskPlatformFetchParams {
  if (!params) return { limit: DEFAULT_LIMIT };
  const result: TaskPlatformFetchParams = { limit: DEFAULT_LIMIT };

  if (params.status && params.status.length > 0) {
    const valid = params.status.filter(isValidTaskStatus);
    if (valid.length > 0) result.status = valid;
  }
  if (params.moduleKind) {
    result.moduleKind = params.moduleKind;
  }
  if (params.limit !== undefined) {
    const n = Math.floor(params.limit);
    result.limit = Math.max(MIN_LIMIT, Math.min(MAX_LIMIT, n));
  }
  return result;
}

// ============================================================================
// 错误辅助
// ============================================================================

async function safeReadErrorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string; error?: { message?: string } };
    return body.error?.message ?? body.message ?? `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

// ============================================================================
// Mock 数据生成
// ============================================================================

const MOCK_MODULE_NAMES: Record<TaskKind, string[]> = {
  task: ['图生图 · gen_01.png → AI 增强放大', '风格迁移 · gen_05 → 动漫风格'],
  model: ['SDXL_v1.0 模型下载', 'ControlNet 模型加载'],
  asset: ['扫描 /mnt/data 目录', '缩略图批量生成'],
  diagnostic: ['诊断问题采集', '诊断包导出'],
};

const MOCK_MODELS: Record<TaskKind, string[]> = {
  task: ['SD XL', 'ComfyUI'],
  model: ['huggingface', 'civitai'],
  asset: ['local-scanner'],
  diagnostic: ['diagnostic-collector'],
};

function makeMockGenericTask(
  id: string,
  moduleKind: TaskKind,
  status: TaskStatus,
  offsetMinutes = 0,
): GenericTask {
  const createdAt = new Date(Date.now() - offsetMinutes * 60_000).toISOString();
  const progress = status === 'pending' ? 0 : status === 'completed' ? 100 : Math.floor(Math.random() * 100);
  const priority = status === 'failed' ? 'high' as const : 'normal' as const;
  const errorMessage = status === 'failed' ? 'Mock error' : null;
  const name = MOCK_MODULE_NAMES[moduleKind][0];

  if (moduleKind === 'task') {
    return {
      id,
      moduleKind: 'task',
      status,
      progress,
      name,
      createdAt,
      priority,
      errorMessage,
      payload: { name: 'mock', model: MOCK_MODELS.task[0] },
    };
  }
  if (moduleKind === 'model') {
    return {
      id,
      moduleKind: 'model',
      status,
      progress,
      name,
      createdAt,
      priority,
      errorMessage,
      payload: {
        modelId: `model-${id}`,
        size: 1024 * 1024 * 100,
        downloaded: Math.floor(Math.random() * 1024 * 1024 * 50),
        speed: 1024 * 1024,
        eta: 60,
        checksum: null,
        targetPath: `/models/${id}`,
      },
    };
  }
  if (moduleKind === 'asset') {
    return {
      id,
      moduleKind: 'asset',
      status,
      progress,
      name,
      createdAt,
      priority,
      errorMessage,
      payload: {
        filePath: `/mnt/data/${id}.png`,
        totalBytes: 1024 * 1024 * 10,
        processedBytes: Math.floor(Math.random() * 1024 * 1024 * 5),
        chunkIndex: 0,
        totalChunks: 10,
      },
    };
  }
  // diagnostic
  return {
    id,
    moduleKind: 'diagnostic',
    status,
    progress,
    name,
    createdAt,
    priority,
    errorMessage,
    payload: { issueId: `issue-${id}`, level: 'info', source: 'api' },
  };
}

function generateMockTasks(count: number, kinds: TaskKind[], statuses: TaskStatus[]): GenericTask[] {
  const tasks: GenericTask[] = [];
  for (let i = 0; i < count; i++) {
    const kind = kinds[i % kinds.length];
    const status = statuses[i % statuses.length];
    tasks.push(makeMockGenericTask(`mock-${kind}-${i + 1}`, kind, status, i * 3));
  }
  return tasks;
}

// ============================================================================
// Mock 实现
// ============================================================================

const MOCK_DEFAULT_STATUSES: TaskStatus[] = [
  'running', 'pending', 'completed', 'failed', 'paused',
];
const MOCK_ALL_KINDS: TaskKind[] = ['task', 'model', 'asset', 'diagnostic'];

async function mockFetchTasks(params?: TaskPlatformFetchParams): Promise<TaskPlatformFetchResult> {
  await new Promise((resolve) => setTimeout(resolve, 200));
  const validated = validateTaskPlatformParams(params);

  const allTasks = generateMockTasks(20, MOCK_ALL_KINDS, MOCK_DEFAULT_STATUSES);

  // moduleKind 过滤
  let filtered = validated.moduleKind
    ? allTasks.filter((t) => t.moduleKind === validated.moduleKind)
    : allTasks;

  // status 过滤
  if (validated.status && validated.status.length > 0) {
    filtered = filtered.filter((t) => validated.status!.includes(t.status));
  }

  // limit
  const limited = filtered.slice(0, validated.limit ?? DEFAULT_LIMIT);

  return {
    tasks: limited,
    total: limited.length,
    hasMore: filtered.length > limited.length,
  };
}

async function mockCancelTask(id: string, moduleKind: TaskKind): Promise<GenericTask> {
  await new Promise((resolve) => setTimeout(resolve, 150));
  return makeMockGenericTask(id, moduleKind, 'cancelling');
}

async function mockRetryTask(id: string, moduleKind: TaskKind): Promise<GenericTask> {
  await new Promise((resolve) => setTimeout(resolve, 150));
  return makeMockGenericTask(id, moduleKind, 'pending');
}

async function mockPauseTask(id: string, moduleKind: TaskKind): Promise<GenericTask> {
  await new Promise((resolve) => setTimeout(resolve, 150));
  return makeMockGenericTask(id, moduleKind, 'paused');
}

async function mockBatchCancelByModule(moduleKind: TaskKind): Promise<BatchOperationResult> {
  await new Promise((resolve) => setTimeout(resolve, 200));
  return {
    succeeded: [`mock-${moduleKind}-1`, `mock-${moduleKind}-3`],
    failed: [],
  };
}

async function mockPauseAllByModule(_moduleKind: TaskKind): Promise<BatchPauseAllResult> {
  await new Promise((resolve) => setTimeout(resolve, 200));
  return { paused: 5, failed: 0 };
}

async function mockExportTaskReport(
  moduleKind: TaskKind,
  format: 'json' | 'csv',
): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, 100));
  return `mock-${moduleKind}-report.${format}`;
}

async function mockClearModuleTasks(_moduleKind: TaskKind): Promise<{ deleted: number }> {
  await new Promise((resolve) => setTimeout(resolve, 100));
  return { deleted: 5 };
}

// ============================================================================
// 模式切换
// ============================================================================

let USE_MOCK_API = true;
export function setUseMockApiTaskPlatform(useMock: boolean): void {
  USE_MOCK_API = useMock;
}
export function isUsingMockApiTaskPlatform(): boolean {
  return USE_MOCK_API;
}

// ============================================================================
// 公开 API
// ============================================================================

export const taskPlatformApi = {
  /**
   * GET /api/task-platform/tasks?moduleKind=&status=&limit=
   * 获取任务列表（支持 moduleKind + 多 status + limit）
   */
  fetchTasks: (params?: TaskPlatformFetchParams): Promise<TaskPlatformFetchResult> =>
    USE_MOCK_API ? mockFetchTasks(params) : realFetchTasks(params),

  /**
   * POST /api/task-platform/tasks/:id/cancel?module=:kind
   * 取消任务
   */
  cancelTask: (id: string, moduleKind: TaskKind): Promise<GenericTask> =>
    USE_MOCK_API ? mockCancelTask(id, moduleKind) : realCancelTask(id, moduleKind),

  /**
   * POST /api/task-platform/tasks/:id/retry?module=:kind
   * 重试任务
   */
  retryTask: (id: string, moduleKind: TaskKind): Promise<GenericTask> =>
    USE_MOCK_API ? mockRetryTask(id, moduleKind) : realRetryTask(id, moduleKind),

  /**
   * POST /api/task-platform/tasks/:id/pause?module=:kind
   * 暂停任务
   */
  pauseTask: (id: string, moduleKind: TaskKind): Promise<GenericTask> =>
    USE_MOCK_API ? mockPauseTask(id, moduleKind) : realPauseTask(id, moduleKind),

  /**
   * POST /api/task-platform/tasks/batch/cancel
   * body: { moduleKind, taskIds? } 单 module 内批量
   */
  batchCancelByModule: (moduleKind: TaskKind, taskIds?: string[]): Promise<BatchOperationResult> =>
    USE_MOCK_API
      ? mockBatchCancelByModule(moduleKind)
      : realBatchCancelByModule(moduleKind, taskIds),

  /**
   * POST /api/task-platform/tasks/batch/pause
   * body: { moduleKind } 单 module 内批量暂停
   */
  pauseAllByModule: (moduleKind: TaskKind): Promise<BatchPauseAllResult> =>
    USE_MOCK_API ? mockPauseAllByModule(moduleKind) : realPauseAllByModule(moduleKind),

  /**
   * GET /api/task-platform/tasks/export?module=:kind&format=:format
   * 导出任务报告
   */
  exportTaskReport: (moduleKind: TaskKind, format: 'json' | 'csv'): Promise<string> =>
    USE_MOCK_API
      ? mockExportTaskReport(moduleKind, format)
      : realExportTaskReport(moduleKind, format),

  /**
   * DELETE /api/task-platform/tasks?moduleKind=:kind
   * 清除单 module 任务
   */
  clearModuleTasks: (moduleKind: TaskKind): Promise<{ deleted: number }> =>
    USE_MOCK_API ? mockClearModuleTasks(moduleKind) : realClearModuleTasks(moduleKind),
};

// ============================================================================
// 真实 API（05/09/18 Accept 后启用）
// ============================================================================

async function realFetchTasks(params?: TaskPlatformFetchParams): Promise<TaskPlatformFetchResult> {
  const validated = validateTaskPlatformParams(params);
  const url = buildUrl('/tasks', {
    moduleKind: validated.moduleKind,
    status: validated.status,
    limit: validated.limit,
  });
  const res = await fetch(url, { method: 'GET' });
  if (!res.ok) {
    const msg = await safeReadErrorMessage(res);
    throw new Error(msg);
  }
  const body = (await res.json()) as TaskPlatformFetchResult;
  return {
    ...body,
    tasks: body.tasks.map((t) => sanitizeGenericTask(t) ?? t).filter((t): t is GenericTask => t !== null),
  };
}

async function realCancelTask(id: string, moduleKind: TaskKind): Promise<GenericTask> {
  const url = buildUrl(`/tasks/${encodeURIComponent(id)}/cancel`, { module: moduleKind });
  const res = await fetch(url, { method: 'POST' });
  if (!res.ok) {
    throw new Error(await safeReadErrorMessage(res));
  }
  return (await res.json()) as GenericTask;
}

async function realRetryTask(id: string, moduleKind: TaskKind): Promise<GenericTask> {
  const url = buildUrl(`/tasks/${encodeURIComponent(id)}/retry`, { module: moduleKind });
  const res = await fetch(url, { method: 'POST' });
  if (!res.ok) {
    throw new Error(await safeReadErrorMessage(res));
  }
  return (await res.json()) as GenericTask;
}

async function realPauseTask(id: string, moduleKind: TaskKind): Promise<GenericTask> {
  const url = buildUrl(`/tasks/${encodeURIComponent(id)}/pause`, { module: moduleKind });
  const res = await fetch(url, { method: 'POST' });
  if (!res.ok) {
    throw new Error(await safeReadErrorMessage(res));
  }
  return (await res.json()) as GenericTask;
}

async function realBatchCancelByModule(
  moduleKind: TaskKind,
  taskIds?: string[],
): Promise<BatchOperationResult> {
  const url = buildUrl('/tasks/batch/cancel');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ moduleKind, taskIds }),
  });
  if (!res.ok) {
    throw new Error(await safeReadErrorMessage(res));
  }
  return (await res.json()) as BatchOperationResult;
}

async function realPauseAllByModule(moduleKind: TaskKind): Promise<BatchPauseAllResult> {
  const url = buildUrl('/tasks/batch/pause');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ moduleKind }),
  });
  if (!res.ok) {
    throw new Error(await safeReadErrorMessage(res));
  }
  return (await res.json()) as BatchPauseAllResult;
}

async function realExportTaskReport(
  moduleKind: TaskKind,
  format: 'json' | 'csv',
): Promise<string> {
  const url = buildUrl('/tasks/export', { module: moduleKind, format });
  const res = await fetch(url, { method: 'GET' });
  if (!res.ok) {
    throw new Error(await safeReadErrorMessage(res));
  }
  return await res.text();
}

async function realClearModuleTasks(moduleKind: TaskKind): Promise<{ deleted: number }> {
  const url = buildUrl('/tasks', { moduleKind });
  const res = await fetch(url, { method: 'DELETE' });
  if (!res.ok) {
    throw new Error(await safeReadErrorMessage(res));
  }
  return (await res.json()) as { deleted: number };
}

// ============================================================================
// SSE URL
// ============================================================================

export function getTaskPlatformSseUrl(): string {
  return buildUrl('/tasks/stream');
}

/** URL builder 导出（测试用）*/
export { buildUrl as buildTaskPlatformUrl };

/** BATCH_MAX 导出（测试用）*/
export { BATCH_MAX };
