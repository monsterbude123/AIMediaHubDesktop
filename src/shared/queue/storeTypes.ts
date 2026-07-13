// src/shared/queue/storeTypes.ts
// 21-queue-platform: Store 相关类型定义（独立文件避免循环引用）

import type { GenericTask, TaskKind } from './types';
import type { TaskStatus } from '@shared/types/task';

// ============================================================================
// Load Status
// ============================================================================

export type TaskPlatformLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

// ============================================================================
// Fetch Params / Result
// ============================================================================

export interface TaskPlatformFetchParams {
  status?: TaskStatus[];
  moduleKind?: TaskKind;
  limit?: number;
}

export interface TaskPlatformFetchResult {
  tasks: GenericTask[];
  total: number;
  hasMore: boolean;
}

// ============================================================================
// Batch Operation Result
// ============================================================================

export interface BatchOperationResult {
  succeeded: string[];
  failed: Array<{ id: string; code: string; message: string }>;
}

export interface BatchPauseAllResult {
  paused: number;
  failed: number;
}

// ============================================================================
// Module Filter
// ============================================================================

export type ViewMode = 'grouped' | 'switcher' | 'mixed';

export interface ModuleFilter {
  moduleKind?: TaskKind;
  viewMode?: ViewMode;
}
