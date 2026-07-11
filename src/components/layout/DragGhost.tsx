// src/components/layout/DragGhost.tsx
// 自定义拖拽幽灵 — 用 div 替代 cloneNode + setDragImage
// 与 contracts/domain-models.md §C14.3 + validation-rules.md §C14.5 对齐
// 对应 tasks.md T33 / design.md §C14.5

import { DEFAULT_GHOST_STYLE, type DragGhostModel, type Tab } from '@shared/types/workbench';
import { getIcon } from '@shared/icons';

export interface DragGhostProps {
  tab: Tab;
  style?: Partial<DragGhostModel>;
}

/**
 * 构造 DragGhostModel（纯函数 — 供 contract test 与 useDragTab 复用）
 * @param tab 源 Tab
 * @param overrides 覆盖默认样式字段
 */
export function createDragGhost(tab: Tab, overrides: Partial<DragGhostModel> = {}): DragGhostModel {
  return {
    title: tab.title,
    icon: tab.icon ?? null,
    opacity: DEFAULT_GHOST_STYLE.opacity,
    hasBorder: DEFAULT_GHOST_STYLE.hasBorder,
    hasRounded: DEFAULT_GHOST_STYLE.hasRounded,
    hasShadow: DEFAULT_GHOST_STYLE.hasShadow,
    offsetX: DEFAULT_GHOST_STYLE.offsetX,
    offsetY: DEFAULT_GHOST_STYLE.offsetY,
    ...overrides,
  };
}

/**
 * 校验 ghost 样式字段是否在合法范围内
 * @returns null 表示合法；否则返回错误描述
 */
export function validateGhostStyle(style: Partial<DragGhostModel>): string | null {
  if (style.opacity !== undefined && (style.opacity <= 0 || style.opacity > 1)) {
    return `opacity must be in (0, 1], got ${style.opacity}`;
  }
  if (style.offsetX !== undefined && style.offsetX < 0) {
    return `offsetX must be >= 0, got ${style.offsetX}`;
  }
  if (style.offsetY !== undefined && style.offsetY < 0) {
    return `offsetY must be >= 0, got ${style.offsetY}`;
  }
  return null;
}

/**
 * DragGhost 组件 — 由 DropOverlay 渲染到 portal
 * 静态渲染（不跟手）— 跟手由 useDragTab 在 dragover 中通过 transform 实时更新
 */
export function DragGhost({ tab, style }: DragGhostProps) {
  const model = createDragGhost(tab, style);
  const Icon = model.icon ? getIcon(model.icon) : null;

  return (
    <div
      data-component="drag-ghost"
      data-testid="drag-ghost"
      data-tab-id={tab.id}
      className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-primary rounded-md shadow-xl bg-card"
      style={{
        opacity: model.opacity,
        // 默认隐藏在屏幕外；useDragTab 在 dragover 中实时更新 transform
        transform: 'translate(-9999px, -9999px)',
      }}
      aria-hidden="true"
    >
      {Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      <span className="truncate max-w-[120px]">{model.title}</span>
    </div>
  );
}

/**
 * setDragImage 注册入口（供 useDragTab onDragStart 调用）
 * 参考 contracts/validation-rules.md §C14.5
 * - 创建临时 div 元素
 * - setDragImage 拍快照（原生 DnD 限制 — 只在 dragstart 时拍一次）
 * - 返回 cleanup 函数（dragend 时移除）
 */
export function registerDragImage(tab: Tab): () => void {
  const ghost = document.createElement('div');
  const model = createDragGhost(tab);
  ghost.setAttribute('data-testid', 'drag-ghost-registered');
  ghost.style.opacity = `${model.opacity}`;
  ghost.style.position = 'absolute';
  ghost.style.top = '-9999px';
  ghost.style.pointerEvents = 'none';
  ghost.style.padding = '4px 8px';
  ghost.style.background = 'rgba(0,0,0,0.85)';
  ghost.style.color = '#fff';
  ghost.style.borderRadius = '4px';
  ghost.style.fontSize = '12px';
  ghost.textContent = model.title;
  document.body.appendChild(ghost);

  return () => {
    if (document.body.contains(ghost)) {
      document.body.removeChild(ghost);
    }
  };
}
