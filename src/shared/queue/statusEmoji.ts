// src/shared/queue/statusEmoji.ts
// 21-queue-platform: 7 状态 emoji + 颜色映射（跨 4 module 复用）
// Authority: docs/specs/changes/21-queue-platform/contracts/domain-models.md §2.3
// 复用 16 + 扩展 cancelling 边界态

import type { TaskStatus } from '@shared/types/task';
import type { TaskKind } from './types';

// ============================================================================
// 7 状态 emoji 映射（跨 4 module 复用 100%）
// ============================================================================

/** 7 状态 emoji（与 queue-integration.md §1.1 完全一致）*/
export const STATUS_EMOJI: Record<TaskStatus, string> = {
  pending: '⏳',
  running: '🔄',
  paused: '⏸',
  completed: '✅',
  failed: '❌',
  cancelled: '🚫',
  cancelling: '⟳', // 21 新增边界态
};

/** 7 状态颜色（Tailwind token，不写 hex）*/
export const STATUS_COLOR: Record<TaskStatus, string> = {
  pending: 'text-muted-foreground',
  running: 'text-blue-500',
  paused: 'text-yellow-500',
  completed: 'text-green-500',
  failed: 'text-red-500',
  cancelled: 'text-muted-foreground',
  cancelling: 'text-orange-500 animate-spin',
};

/** 7 状态背景色（用于进度条/按钮）*/
export const STATUS_BG: Record<TaskStatus, string> = {
  pending: 'bg-gray-300',
  running: 'bg-blue-500',
  paused: 'bg-yellow-500',
  completed: 'bg-green-500',
  failed: 'bg-red-500',
  cancelled: 'bg-gray-400',
  cancelling: 'bg-orange-500',
};

/** 获取状态 emoji */
export function getStatusEmoji(status: TaskStatus): string {
  return STATUS_EMOJI[status];
}

/** 获取状态颜色（Tailwind class）*/
export function getStatusColor(status: TaskStatus): string {
  return STATUS_COLOR[status];
}

// ============================================================================
// 4 module 视觉标识（21 新增，TaskPlatformView 渲染用）
// ============================================================================

/** 模块 emoji（StatusBar / 行内显示）*/
export const MODULE_EMOJI: Record<TaskKind, string> = {
  task: '📋',
  model: '📦',
  asset: '📁',
  diagnostic: '🔍',
};

/** 模块图标名（Lucide React 引用，组件层用）*/
export const MODULE_ICON_NAME: Record<TaskKind, string> = {
  task: 'ListTodo',
  model: 'Boxes',
  asset: 'FolderOpen',
  diagnostic: 'Activity',
};

/** 模块显示名（中文）*/
export const MODULE_DISPLAY_NAME: Record<TaskKind, string> = {
  task: '任务',
  model: '模型',
  asset: '资产',
  diagnostic: '诊断',
};

export function getModuleEmoji(kind: TaskKind): string {
  return MODULE_EMOJI[kind];
}

export function getModuleDisplayName(kind: TaskKind): string {
  return MODULE_DISPLAY_NAME[kind];
}
