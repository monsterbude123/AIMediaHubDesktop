// src/types/diagnostic-events.ts
// 15-bottom-panel-problems: 事件类型定义
// Authority: docs/specs/changes/15-bottom-panel-problems/contracts/events.md

import type { IssueLevelFilter } from '@/stores/problemsFilterStore';

/** problems:filter:change 事件 payload */
export interface ProblemsFilterChangeEvent {
  event: 'problems:filter:change';
  /** 新过滤值 */
  filter: IssueLevelFilter;
  /** 旧过滤值 */
  previousFilter: IssueLevelFilter;
  /** 是否来自持久化恢复 */
  fromPersistence: boolean;
  /** 事件时间戳 */
  timestamp: string;
}

/** 15 内部事件总线类型表 */
export interface ProblemsEventMap {
  'problems:filter:change': ProblemsFilterChangeEvent;
}

/** 类型安全的 CustomEvent 监听辅助 */
export function onProblemsEvent<K extends keyof ProblemsEventMap>(
  event: K,
  handler: (e: CustomEvent<ProblemsEventMap[K]>) => void,
): () => void {
  const listener = handler as EventListener;
  window.addEventListener(event, listener);
  return () => window.removeEventListener(event, listener);
}
