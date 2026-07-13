// src/shared/queue/validators.ts
// 21-queue-platform: 字段校验 + 防御性 sanitize
// Authority: docs/specs/changes/21-queue-platform/contracts/validation-rules.md §1

import type { TaskPriority } from '@shared/types/task';
import { isValidTaskStatus, clampProgress, isValidProgress } from '@shared/validators/task';
import type {
  TaskKind,
  GenericTask,
  TaskPayload,
  ModelDownloadPayload,
  AssetProcessPayload,
  DiagnosticCollectPayload,
} from './types';
import { isValidTaskKind, TASK_KINDS } from './types';

// ============================================================================
// TaskKind 校验
// ============================================================================

export { isValidTaskKind, TASK_KINDS };

/** 检查并返回合法 TaskKind（非法返回 null）*/
export function parseTaskKind(s: unknown): TaskKind | null {
  return isValidTaskKind(s) ? s : null;
}

// ============================================================================
// TaskPriority 校验（沿用 16）
// ============================================================================

export const TASK_PRIORITIES: readonly TaskPriority[] = ['low', 'normal', 'high', 'urgent'] as const;

export const PRIORITY_ORDER: Record<TaskPriority, number> = {
  low: 1,
  normal: 2,
  high: 3,
  urgent: 4,
};

export function isValidTaskPriority(p: unknown): p is TaskPriority {
  return typeof p === 'string' && (TASK_PRIORITIES as readonly string[]).includes(p);
}

// ============================================================================
// progress 范围校验（沿用 16）
// ============================================================================

export { isValidProgress, clampProgress };

export const PROGRESS_MIN = 0;
export const PROGRESS_MAX = 100;

// ============================================================================
// ISO 8601 时间戳校验
// ============================================================================

const ISO_8601_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

export function isValidISOTimestamp(s: unknown): s is string {
  return typeof s === 'string' && ISO_8601_REGEX.test(s) && !Number.isNaN(Date.parse(s));
}

// ============================================================================
// 4 Payload 校验
// ============================================================================

/** TaskPayload 校验 */
export function isValidTaskPayload(p: unknown): p is TaskPayload {
  if (typeof p !== 'object' || p === null) return false;
  const obj = p as Record<string, unknown>;
  return (
    typeof obj.name === 'string' &&
    typeof obj.model === 'string' &&
    (obj.resultAssetId === undefined || typeof obj.resultAssetId === 'string') &&
    (obj.queuePosition === undefined || (typeof obj.queuePosition === 'number' && obj.queuePosition >= 1))
  );
}

/** ModelDownloadPayload 校验 */
export function isValidModelDownloadPayload(p: unknown): p is ModelDownloadPayload {
  if (typeof p !== 'object' || p === null) return false;
  const obj = p as Record<string, unknown>;
  return (
    typeof obj.modelId === 'string' && obj.modelId.length > 0 &&
    typeof obj.size === 'number' && obj.size >= 0 &&
    typeof obj.downloaded === 'number' && obj.downloaded >= 0 && obj.downloaded <= (obj.size as number) &&
    typeof obj.speed === 'number' && obj.speed >= 0 &&
    typeof obj.eta === 'number' && obj.eta >= 0 &&
    (obj.checksum === null || typeof obj.checksum === 'string') &&
    typeof obj.targetPath === 'string'
  );
}

/** AssetProcessPayload 校验 */
export function isValidAssetProcessPayload(p: unknown): p is AssetProcessPayload {
  if (typeof p !== 'object' || p === null) return false;
  const obj = p as Record<string, unknown>;
  return (
    typeof obj.filePath === 'string' &&
    typeof obj.totalBytes === 'number' && obj.totalBytes >= 0 &&
    typeof obj.processedBytes === 'number' && obj.processedBytes >= 0 &&
    obj.processedBytes <= (obj.totalBytes as number) &&
    typeof obj.chunkIndex === 'number' && obj.chunkIndex >= 0 &&
    typeof obj.totalChunks === 'number' && obj.totalChunks >= 0 &&
    obj.chunkIndex <= (obj.totalChunks as number)
  );
}

/** DiagnosticCollectPayload 校验 */
export function isValidDiagnosticCollectPayload(p: unknown): p is DiagnosticCollectPayload {
  if (typeof p !== 'object' || p === null) return false;
  const obj = p as Record<string, unknown>;
  return (
    typeof obj.issueId === 'string' && obj.issueId.length > 0 &&
    (obj.level === 'info' || obj.level === 'warning' || obj.level === 'error') &&
    (obj.source === 'api' || obj.source === 'react' || obj.source === 'scanner' ||
      obj.source === 'plugin' || obj.source === 'manual' || obj.source === 'unhandledrejection') &&
    (obj.contextJson === undefined || typeof obj.contextJson === 'string')
  );
}

/** 跨 module payload 校验 dispatch */
export function isValidPayload(kind: TaskKind, p: unknown): boolean {
  switch (kind) {
    case 'task': return isValidTaskPayload(p);
    case 'model': return isValidModelDownloadPayload(p);
    case 'asset': return isValidAssetProcessPayload(p);
    case 'diagnostic': return isValidDiagnosticCollectPayload(p);
  }
}

// ============================================================================
// GenericTask sanitize（防御性写入）
// ============================================================================

/** 清理并校验 GenericTask（与 16 sanitizeTask 行为一致 + moduleKind 校验）*/
export function sanitizeGenericTask(task: unknown): GenericTask | null {
  if (!task || typeof task !== 'object') {
    // eslint-disable-next-line no-console
    console.warn('[sanitizeGenericTask] not an object', task);
    return null;
  }
  const obj = task as Record<string, unknown>;

  // 1. id 必填
  if (typeof obj.id !== 'string' || obj.id.length === 0) {
    // eslint-disable-next-line no-console
    console.warn('[sanitizeGenericTask] missing id', task);
    return null;
  }

  // 2. moduleKind 必填且合法
  if (!isValidTaskKind(obj.moduleKind)) {
    // eslint-disable-next-line no-console
    console.warn('[sanitizeGenericTask] invalid moduleKind', obj.moduleKind);
    return null;
  }

  // 3. status 必填且合法
  if (!isValidTaskStatus(obj.status)) {
    // eslint-disable-next-line no-console
    console.warn('[sanitizeGenericTask] invalid status', obj.status);
    return null;
  }

  // 4. progress 必填且合法（自动 clamp）
  let progress = typeof obj.progress === 'number' ? obj.progress : 0;
  if (!isValidProgress(progress)) {
    progress = clampProgress(progress);
  }

  // 5. priority 必填且合法
  if (!isValidTaskPriority(obj.priority)) {
    // eslint-disable-next-line no-console
    console.warn('[sanitizeGenericTask] invalid priority', obj.priority);
    return null;
  }

  // 6. createdAt 必填且 ISO 8601
  if (!isValidISOTimestamp(obj.createdAt)) {
    // eslint-disable-next-line no-console
    console.warn('[sanitizeGenericTask] invalid createdAt', obj.createdAt);
    return null;
  }

  // 7. payload 必填且按 kind 合法
  if (!isValidPayload(obj.moduleKind, obj.payload)) {
    // eslint-disable-next-line no-console
    console.warn('[sanitizeGenericTask] invalid payload for moduleKind', obj.moduleKind, obj.payload);
    return null;
  }

  // 8. errorMessage 可选
  if (obj.errorMessage !== null && obj.errorMessage !== undefined && typeof obj.errorMessage !== 'string') {
    return null;
  }

  // 9. startedAt / completedAt 可选
  if (obj.startedAt !== undefined && !isValidISOTimestamp(obj.startedAt)) {
    // 静默修正
    obj.startedAt = undefined;
  }
  if (obj.completedAt !== undefined && !isValidISOTimestamp(obj.completedAt)) {
    obj.completedAt = undefined;
  }

  // 10. moduleKind 一致性（discriminated union 编译时检查 + 运行时断言）
  if ((obj as { moduleKind: TaskKind }).moduleKind !== obj.moduleKind) {
    return null;
  }

  return obj as unknown as GenericTask;
}
