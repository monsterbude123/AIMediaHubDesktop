// src/shared/types/workbench-events.ts
// Workbench 事件类型定义
// 与 contracts/events.md §2-7 字段 1:1 对齐

import type { DropZone, SplitNode } from './workbench';

// ── §2 module:open ──

export interface ModuleOpenEvent {
  event: 'module:open';
  /** 打开的模块 ID */
  moduleId: string;
  /** 新创建的 Tab ID */
  tabId: string;
  /** 模块私有数据（可选） */
  data?: unknown;
  /** 事件时间戳 */
  timestamp: string; // ISO 8601
}

// ── §3 module:close ──

export interface ModuleCloseEvent {
  event: 'module:close';
  /** 被关闭的 Tab ID */
  tabId: string;
  /** 被关闭的模块 ID */
  moduleId: string;
  /** 该模块是否还有其他打开的 Tab */
  hasOtherTabs: boolean;
  /** 事件时间戳 */
  timestamp: string;
}

// ── §4 workbench:tab:drag-end ──

export interface TabDragEndEvent {
  event: 'workbench:tab:drag-end';
  /** 被拖拽的 Tab ID */
  tabId: string;
  /** 源 Leaf ID */
  sourceLeafId: string;
  /** 目标 Leaf ID（center 落点时 = sourceLeafId） */
  targetLeafId: string;
  /** 落点区域 */
  zone: DropZone;
  /** 拖拽后的新 root SplitNode 快照（可选，供调试） */
  newRootSnapshot?: SplitNode;
  /** 事件时间戳 */
  timestamp: string;
}

// ── §5 workbench:layout:resize ──

export interface LayoutResizeEvent {
  event: 'workbench:layout:resize';
  /** 被调整的面板 */
  panel: 'sidebar' | 'rightPanel' | 'bottomPanel';
  /** 新尺寸 (px) */
  size: number;
  /** 事件时间戳 */
  timestamp: string;
}

// ── §6 workbench:responsive:change ──

export interface ResponsiveChangeEvent {
  event: 'workbench:responsive:change';
  /** 当前视口宽度 (px) */
  width: number;
  /** 是否移动端 */
  isMobile: boolean;
  /** 是否平板 */
  isTablet: boolean;
  /** 之前的断点模式 */
  previousMode: 'desktop' | 'tablet' | 'mobile';
  /** 当前的断点模式 */
  currentMode: 'desktop' | 'tablet' | 'mobile';
  /** 事件时间戳 */
  timestamp: string;
}

// ── §7 workbench:panel:toggle ──

export interface PanelToggleEvent {
  event: 'workbench:panel:toggle';
  /** 被切换的面板 */
  panel: 'sidebar' | 'rightPanel' | 'bottomPanel';
  /** 面板新状态 */
  open: boolean;
  /** 事件时间戳 */
  timestamp: string;
}

// ── 事件映射 ──

export interface WorkbenchEventMap {
  'module:open': ModuleOpenEvent;
  'module:close': ModuleCloseEvent;
  'workbench:tab:drag-end': TabDragEndEvent;
  'workbench:layout:resize': LayoutResizeEvent;
  'workbench:responsive:change': ResponsiveChangeEvent;
  'workbench:panel:toggle': PanelToggleEvent;
}

// ── 类型安全的 CustomEvent 监听辅助 ──

/** 类型安全的 CustomEvent 监听辅助，返回取消函数 */
export function onWorkbenchEvent<K extends keyof WorkbenchEventMap>(
  event: K,
  handler: (e: CustomEvent<WorkbenchEventMap[K]>) => void
): () => void {
  const listener = handler as EventListener;
  window.addEventListener(event, listener);
  return () => window.removeEventListener(event, listener);
}

/** 类型安全的 CustomEvent 派发辅助 */
export function emitWorkbenchEvent<K extends keyof WorkbenchEventMap>(
  event: K,
  detail: WorkbenchEventMap[K]
): void {
  window.dispatchEvent(new CustomEvent(event, { detail }));
}
