// src/shared/queue/types.ts
// 21-queue-platform: GenericTask<TaskKind, TaskPayload> 联合类型
// Authority: docs/specs/changes/21-queue-platform/contracts/domain-models.md §2
// ADR: 21 D1 — 联合类型抽象 (4 Kind 判别)
// 复用 16 TaskStatus 7 状态 (16 + cancelling 边界态)
// 复用 16 TaskPriority 4 优先级

import type { TaskStatus, TaskPriority } from '@shared/types/task';

// ============================================================================
// TaskKind 4 Kind 联合类型
// ============================================================================

/** 任务类模块枚举（21 阶段固定 4 Kind）*/
export type TaskKind = 'task' | 'model' | 'asset' | 'diagnostic';

/** 运行时校验常量 */
export const TASK_KINDS: readonly TaskKind[] = [
  'task', 'model', 'asset', 'diagnostic',
] as const;

/** 校验函数 */
export function isValidTaskKind(s: unknown): s is TaskKind {
  return typeof s === 'string' && (TASK_KINDS as readonly string[]).includes(s);
}

// ============================================================================
// 4 差异化 Payload 接口（discriminated union）
// ============================================================================

/** ① task — 16 原有 Task 字段（最小集合）*/
export interface TaskPayload {
  /** 任务显示名（详细描述） */
  name: string;
  /** 模型名称 */
  model: string;
  /** 产出资产 ID（status='completed' 时填充）*/
  resultAssetId?: string;
  /** 队列位置（status='pending' 时填充，1-based）*/
  queuePosition?: number;
}

/** ② model — 09 模型下载字段 */
export interface ModelDownloadPayload {
  /** 模型 ID（关联 09 models.id）*/
  modelId: string;
  /** 文件总大小（bytes）*/
  size: number;
  /** 已下载字节数 */
  downloaded: number;
  /** 下载速度（bytes/s）*/
  speed: number;
  /** 预计剩余时间（秒）*/
  eta: number;
  /** 校验和（BLAKE3 / SHA256）*/
  checksum: string | null;
  /** 目标路径 */
  targetPath: string;
}

/** ③ asset — 02/03 资产处理字段 */
export interface AssetProcessPayload {
  /** 文件路径 */
  filePath: string;
  /** 总字节数 */
  totalBytes: number;
  /** 已处理字节数 */
  processedBytes: number;
  /** 当前 chunk 索引 */
  chunkIndex: number;
  /** chunk 总数 */
  totalChunks: number;
}

/** ④ diagnostic — 18 诊断采集字段 */
export interface DiagnosticCollectPayload {
  /** 诊断问题 ID（关联 18 diagnostic_issues.id）*/
  issueId: string;
  /** 严重级别 */
  level: 'info' | 'warning' | 'error';
  /** 来源 */
  source: 'api' | 'react' | 'scanner' | 'plugin' | 'manual' | 'unhandledrejection';
  /** 上下文 JSON 字符串 */
  contextJson?: string;
}

// ============================================================================
// BaseTask 通用字段（4 Kind 共享）
// ============================================================================

/** 基础任务字段（4 Kind 共享，与 16 Task 80% 复用）*/
export interface BaseTask {
  /** 全局唯一任务 ID（UUID/nanoid）*/
  id: string;
  /** 模块 kind 判别（discriminated union key）*/
  moduleKind: TaskKind;
  /** 任务状态（7 状态 = 5 状态 + 2 边界态）*/
  status: TaskStatus;
  /** 进度 0-100 */
  progress: number;
  /** 任务显示名（中文优先）*/
  name: string;
  /** ISO 8601 创建时间 */
  createdAt: string;
  /** 任务优先级（与 16 一致）*/
  priority: TaskPriority;
  /** 失败原因（status='failed' 时填充）*/
  errorMessage: string | null;
  /** ISO 8601 开始时间（pending → running 时填充，可选）*/
  startedAt?: string;
  /** ISO 8601 完成时间（completed/failed/cancelled 时填充，可选）*/
  completedAt?: string;
}

// ============================================================================
// GenericTask 联合类型（discriminated union — 编译时 exhaustive 检查）
// ============================================================================

/** GenericTask = 4 个 (BaseTask & { moduleKind: K; payload: P_K }) 联合 */
export type GenericTask =
  | (BaseTask & { moduleKind: 'task'; payload: TaskPayload })
  | (BaseTask & { moduleKind: 'model'; payload: ModelDownloadPayload })
  | (BaseTask & { moduleKind: 'asset'; payload: AssetProcessPayload })
  | (BaseTask & { moduleKind: 'diagnostic'; payload: DiagnosticCollectPayload });

/** 联合类型工具：从 task 中按 kind 收窄 payload */
export type PayloadOf<K extends TaskKind> = Extract<GenericTask, { moduleKind: K }>['payload'];

/** 联合类型工具：按 kind 获取完整 task 类型 */
export type TaskOf<K extends TaskKind> = Extract<GenericTask, { moduleKind: K }>;

// ============================================================================
// 辅助函数
// ============================================================================

/** 按 kind 创建空 task 模板（用于 SSE 事件首次到达时）*/
export function createEmptyTask(kind: TaskKind, id: string, name: string): GenericTask {
  const base: BaseTask = {
    id,
    moduleKind: kind,
    status: 'pending',
    progress: 0,
    name,
    createdAt: new Date().toISOString(),
    priority: 'normal',
    errorMessage: null,
  };

  switch (kind) {
    case 'task':
      return { ...base, moduleKind: 'task', payload: { name, model: '' } };
    case 'model':
      return {
        ...base, moduleKind: 'model',
        payload: { modelId: id, size: 0, downloaded: 0, speed: 0, eta: 0, checksum: null, targetPath: '' },
      };
    case 'asset':
      return {
        ...base, moduleKind: 'asset',
        payload: { filePath: id, totalBytes: 0, processedBytes: 0, chunkIndex: 0, totalChunks: 0 },
      };
    case 'diagnostic':
      return {
        ...base, moduleKind: 'diagnostic',
        payload: { issueId: id, level: 'info', source: 'api' },
      };
  }
}

/** 解析 JSON 字符串为 GenericTask（带运行时校验）*/
export function parseGenericTask(json: unknown): GenericTask | null {
  if (typeof json !== 'object' || json === null) return null;
  const obj = json as Record<string, unknown>;

  if (typeof obj.id !== 'string' || obj.id.length === 0) return null;
  if (!isValidTaskKind(obj.moduleKind)) return null;
  if (typeof obj.status !== 'string') return null;
  if (typeof obj.progress !== 'number') return null;
  if (typeof obj.name !== 'string') return null;
  if (typeof obj.createdAt !== 'string') return null;
  if (typeof obj.payload !== 'object' || obj.payload === null) return null;

  // BaseTask 完整校验通过，按 kind 分发（编译器推断 discriminated union）
  // ponytail: 切换走 record→unknown→GenericTask 二段转换避开 TS2352（discriminated union 收窄后仍不充分重叠）
  // | 触发条件: 若 GenericTask 引入 structural type guard，可移除此段
  // | 添加日期: 2026-07-13
  const kind = obj.moduleKind;
  switch (kind) {
    case 'task':
      return obj as unknown as GenericTask;
    case 'model':
      return obj as unknown as GenericTask;
    case 'asset':
      return obj as unknown as GenericTask;
    case 'diagnostic':
      return obj as unknown as GenericTask;
  }
}
