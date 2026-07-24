// src/shared/types/workbench.ts
// Workbench 领域模型类型定义
// 与 contracts/domain-models.md §1-6 字段 1:1 对齐

import type { ComponentType } from 'react';

// ── §1 ModuleDef — 模块注册协议 ──

/** Sidebar 内部 Tab 定义 */
export interface SidebarTabDef {
  /** Tab 唯一标识（如 "explorer", "filter"） */
  id: string;
  /** Tab 显示标签 */
  label: string;
  /** Lucide 图标名称（字符串形式，运行时通过动态 Icon 组件解析） */
  icon: string;
  /** Tab 对应的 React 组件（渲染在 SidebarContent 内） */
  component: ComponentType;
}

/** 模块注册定义 */
export interface ModuleDef {
  /** 模块唯一标识（如 "assets", "ai-services", "tasks", "tags"） */
  id: string;
  /** 模块显示名称（如 "资产管理"） */
  name: string;
  /** Lucide 图标名称（显示在 ActivityBar 和 Tab 上） */
  icon: string;
  /** ActivityBar 排序权重（越小越靠前，默认 999） */
  order?: number;
  /** 模块主视图组件（渲染在 WorkbenchArea 的 TabPane 中） */
  component: ComponentType;
  /** 模块在 Sidebar 抽屉中注册的 Tab 组 */
  sidebarTabs?: SidebarTabDef[];
  /** 模块在 RightPanel 中注册的辅助面板组件 */
  rightPanelComponent?: ComponentType;
}

// ── §2 Tab — 打开的模块标签 ──

export interface Tab {
  /** 全局唯一 Tab ID（如 "tab-assets-001"），使用 nanoid 生成 */
  id: string;
  /** 关联的模块 ID（对应 ModuleDef.id） */
  moduleId: string;
  /** Tab 标题（默认取 ModuleDef.name，模块可自定义） */
  title: string;
  /** Lucide 图标名称（默认取 ModuleDef.icon） */
  icon: string;
  /** 模块私有数据（如 assetId、taskId），由模块自行管理 */
  data?: unknown;
  /** 是否有未保存更改（预留，供后续编辑器模块使用） */
  dirty?: boolean;
}

// ── §3 SplitNode — 递归分屏树 ──

/** 叶子节点 — 一组 Tab 的容器 */
export interface LeafNode {
  type: 'leaf';
  /** 全局唯一 Leaf ID */
  id: string;
  /** 当前 Leaf 中的所有 Tab */
  tabs: Tab[];
  /** 当前活跃 Tab ID（tabs 为空时 null） */
  activeTabId: string | null;
}

/** 分屏节点 — 将空间沿 row/column 切分 */
export interface SplitBranch {
  type: 'split';
  /** 全局唯一 Split ID */
  id: string;
  /** 切分方向 */
  direction: 'row' | 'column';
  /** 子节点（Leaf 或 嵌套 Split） */
  children: SplitNode[];
  /** 各子节点的尺寸百分比，数组长度 === children.length，总和 100 */
  sizes: number[];
}

/** 递归分屏节点 */
export type SplitNode = LeafNode | SplitBranch;

// ── §6 DropZone — 拖拽落点九宫格 ──

/** 九宫格落点区域 */
export type DropZone =
  | 'center'       // 中心 — 合并到目标 TabPane
  | 'left'         // 左 — 水平分屏，拖拽 Tab 在左
  | 'right'        // 右 — 水平分屏，拖拽 Tab 在右
  | 'up'           // 上 — 垂直分屏，拖拽 Tab 在上
  | 'down'         // 下 — 垂直分屏，拖拽 Tab 在下
  | 'topLeft'      // 左上 — 按「上」处理
  | 'topRight'     // 右上 — 按「上」处理
  | 'bottomLeft'   // 左下 — 按「下」处理
  | 'bottomRight'; // 右下 — 按「下」处理

// ── §5 PanelState 类型 ──

export type BottomPanelTab = 'logs' | 'terminal' | 'output' | 'problems' | 'queue' | 'notifications' | 'events';
export type RightPanelTab = 'metadata' | 'properties' | 'tags';

// ── §C14 增量类型（C14 Batch — 2026-07-07）──

/**
 * DropZone 阈值配置 — 9 宫格分区边界
 * 对应 contracts/domain-models.md §C14.4
 * 默认值 0.25 / 0.75 对齐 vscode 行为
 */
export interface DropZoneThresholds {
  /** 左侧分屏阈值 (默认 0.25) */
  colLeft: number;
  /** 右侧分屏阈值 (默认 0.75) */
  colRight: number;
  /** 上方分屏阈值 (默认 0.25) */
  rowTop: number;
  /** 下方分屏阈值 (默认 0.75) */
  rowBottom: number;
}

/**
 * DEFAULT_THRESHOLDS — vscode 对齐的 25%/75% 阈值
 * Object.freeze 防止运行时意外修改
 */
export const DEFAULT_THRESHOLDS: Readonly<DropZoneThresholds> = Object.freeze({
  colLeft: 0.25,
  colRight: 0.75,
  rowTop: 0.25,
  rowBottom: 0.75,
});

/**
 * DragGhost 拖拽幽灵的样式模型
 * 对应 contracts/domain-models.md §C14.3
 */
export interface DragGhostModel {
  title: string;
  icon: string | null;
  opacity: number;
  hasBorder: boolean;
  hasRounded: boolean;
  hasShadow: boolean;
  offsetX: number;
  offsetY: number;
}

/**
 * DEFAULT_GHOST_STYLE — DragGhost 默认样式常量
 * 对应 contracts/domain-models.md §C14.3 / INV-DND-VSC-04
 * opacity=0.85, offsetX/Y=20 与 vscode 行为对齐
 */
export const DEFAULT_GHOST_STYLE: Readonly<DragGhostModel> = Object.freeze({
  title: '',
  icon: null,
  opacity: 0.85,
  hasBorder: true,
  hasRounded: true,
  hasShadow: true,
  offsetX: 20,
  offsetY: 20,
});

/**
 * SplitPreview 实时预览矩形模型
 * 对应 contracts/domain-models.md §C14.2
 */
export interface SplitPreviewModel {
  position: { left: number; top: number; width: number; height: number };
  color: 'blue' | 'green' | 'gray';
  borderStyle: 'solid' | 'dashed';
  zIndex: 50;
}

/**
 * DropOverlay 全屏透明覆盖层模型
 * 对应 contracts/domain-models.md §C14.1
 */
export interface DropOverlayModel {
  visible: boolean;
  targetLeafId: string | null;
  zone: DropZone | null;
  denied: boolean;
  targetRect: { left: number; top: number; width: number; height: number } | null;
  previewRect: { left: number; top: number; width: number; height: number } | null;
}
