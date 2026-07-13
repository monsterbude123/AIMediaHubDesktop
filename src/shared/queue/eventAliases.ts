// src/shared/queue/eventAliases.ts
// 21-queue-platform: EVENT_ALIAS 桥接（camelCase ↔ snake_case 双向映射）
// Authority: docs/specs/changes/21-queue-platform/contracts/events.md §1.5
// 32 事件 = 4 module × 8 事件
// 兼容模式: 16 api-contracts §2.2 camelCase + snake_case 双格式

import type { TaskKind } from './types';

// ============================================================================
// 32 事件清单（4 module × 8 事件）
// ============================================================================

/** camelCase 主格式（前端消费友好）*/
export const CAMEL_CASE_EVENTS = [
  // task.* (16 沉淀)
  'task.created',
  'task.progress',
  'task.status',
  'task.completed',
  'task.failed',
  'task.cancelled',
  'task.paused',
  'task.batch-update',
  // model.* (21 接入 09)
  'model.download-started',
  'model.download-progress',
  'model.download-completed',
  'model.download-failed',
  'model.download-paused',
  'model.download-resumed',
  'model.download-batch',
  'model.verify-checksum',
  // asset.* (21 接入 02/03)
  'asset.scan-started',
  'asset.scan-progress',
  'asset.scan-completed',
  'asset.scan-failed',
  'asset.thumbnail-progress',
  'asset.hash-completed',
  'asset.batch',
  'asset.verify',
  // diagnostic.* (21 接入 18)
  'diagnostic.collect-started',
  'diagnostic.collect-progress',
  'diagnostic.collect-completed',
  'diagnostic.collect-failed',
  'diagnostic.export-started',
  'diagnostic.export-progress',
  'diagnostic.export-completed',
  'diagnostic.batch',
] as const;

export type CamelCaseEvent = (typeof CAMEL_CASE_EVENTS)[number];

/** snake_case 别名（与 camelCase 一一对应）*/
export const SNAKE_CASE_EVENTS = [
  // task.*
  'task_created',
  'task_progress',
  'task_status',
  'task_completed',
  'task_failed',
  'task_cancelled',
  'task_paused',
  'task_batch',
  // model.*
  'model_download_started',
  'model_download_progress',
  'model_download_completed',
  'model_download_failed',
  'model_download_paused',
  'model_download_resumed',
  'model_download_batch',
  'model_verify_checksum',
  // asset.*
  'asset_scan_started',
  'asset_scan_progress',
  'asset_scan_completed',
  'asset_scan_failed',
  'asset_thumbnail_progress',
  'asset_hash_completed',
  'asset_batch',
  'asset_verify',
  // diagnostic.*
  'diagnostic_collect_started',
  'diagnostic_collect_progress',
  'diagnostic_collect_completed',
  'diagnostic_collect_failed',
  'diagnostic_export_started',
  'diagnostic_export_progress',
  'diagnostic_export_completed',
  'diagnostic_batch',
] as const;

export type SnakeCaseEvent = (typeof SNAKE_CASE_EVENTS)[number];

// ============================================================================
// EVENT_ALIAS Map（snake_case → camelCase 单向桥接）
// ============================================================================

/**
 * snake_case → camelCase 别名映射
 * - 后端 SSE 推送时可能使用 snake_case（如 task_created）
 * - 客户端通过此表桥接到 camelCase 主格式（task.created）
 */
export const EVENT_ALIAS: Readonly<Record<SnakeCaseEvent, CamelCaseEvent>> = {
  // task.*
  task_created: 'task.created',
  task_progress: 'task.progress',
  task_status: 'task.status',
  task_completed: 'task.completed',
  task_failed: 'task.failed',
  task_cancelled: 'task.cancelled',
  task_paused: 'task.paused',
  task_batch: 'task.batch-update',
  // model.*
  model_download_started: 'model.download-started',
  model_download_progress: 'model.download-progress',
  model_download_completed: 'model.download-completed',
  model_download_failed: 'model.download-failed',
  model_download_paused: 'model.download-paused',
  model_download_resumed: 'model.download-resumed',
  model_download_batch: 'model.download-batch',
  model_verify_checksum: 'model.verify-checksum',
  // asset.*
  asset_scan_started: 'asset.scan-started',
  asset_scan_progress: 'asset.scan-progress',
  asset_scan_completed: 'asset.scan-completed',
  asset_scan_failed: 'asset.scan-failed',
  asset_thumbnail_progress: 'asset.thumbnail-progress',
  asset_hash_completed: 'asset.hash-completed',
  asset_batch: 'asset.batch',
  asset_verify: 'asset.verify',
  // diagnostic.*
  diagnostic_collect_started: 'diagnostic.collect-started',
  diagnostic_collect_progress: 'diagnostic.collect-progress',
  diagnostic_collect_completed: 'diagnostic.collect-completed',
  diagnostic_collect_failed: 'diagnostic.collect-failed',
  diagnostic_export_started: 'diagnostic.export-started',
  diagnostic_export_progress: 'diagnostic.export-progress',
  diagnostic_export_completed: 'diagnostic.export-completed',
  diagnostic_batch: 'diagnostic.batch',
};

/** snake_case → camelCase 桥接（未知事件返回 null，不抛错）*/
export function resolveEventAlias(event: string): CamelCaseEvent | null {
  if (event in EVENT_ALIAS) {
    return EVENT_ALIAS[event as SnakeCaseEvent];
  }
  if ((CAMEL_CASE_EVENTS as readonly string[]).includes(event)) {
    return event as CamelCaseEvent;
  }
  return null;
}

// ============================================================================
// Event ↔ ModuleKind 映射
// ============================================================================

/** 从 camelCase 事件中提取 moduleKind（4 Kind 判别）*/
export function getModuleKindFromEvent(event: CamelCaseEvent | SnakeCaseEvent | string): TaskKind | null {
  const resolved = (CAMEL_CASE_EVENTS as readonly string[]).includes(event)
    ? event
    : (event in EVENT_ALIAS ? EVENT_ALIAS[event as SnakeCaseEvent] : null);
  if (!resolved) return null;

  if (resolved.startsWith('task.')) return 'task';
  if (resolved.startsWith('model.')) return 'model';
  if (resolved.startsWith('asset.')) return 'asset';
  if (resolved.startsWith('diagnostic.')) return 'diagnostic';
  return null;
}

/** 检查事件是否属于指定 module（用于 SSE 跨 module 隔离）*/
export function eventBelongsToModule(event: string, kind: TaskKind): boolean {
  return getModuleKindFromEvent(event) === kind;
}

// ============================================================================
// 工具：从 snake_case 转换为 camelCase
// ============================================================================

/** 通用 snake_case → camelCase 转换 */
export function snakeToCamel(s: string): string {
  return s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}
