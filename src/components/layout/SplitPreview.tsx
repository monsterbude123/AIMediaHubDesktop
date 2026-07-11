// src/components/layout/SplitPreview.tsx
// Split 实时预览矩形 — DropOverlay 的子组件
// 与 contracts/domain-models.md §C14.2 + validation-rules.md §C14.4 对齐
// 对应 tasks.md T32 / design.md §C14.4

import type { CSSProperties } from 'react';
import type { DropZone, SplitPreviewModel } from '@shared/types/workbench';

export interface SplitPreviewProps {
  targetRect: DOMRect | null;
  zone: DropZone | null;
  denied?: boolean;
}

/**
 * 计算预览矩形几何（中心 50% / 边缘 50%）
 * 纯函数导出供 contract test 调用
 */
export function computePreviewRect(
  targetRect: DOMRect,
  zone: DropZone,
): { left: number; top: number; width: number; height: number } {
  const halfW = targetRect.width / 2;
  const halfH = targetRect.height / 2;

  switch (zone) {
    case 'left':
      return { left: 0, top: 0, width: halfW, height: targetRect.height };
    case 'right':
      return { left: halfW, top: 0, width: halfW, height: targetRect.height };
    case 'up':
      return { left: 0, top: 0, width: targetRect.width, height: halfH };
    case 'down':
      return { left: 0, top: halfH, width: targetRect.width, height: halfH };
    case 'center':
      return {
        left: 0,
        top: 0,
        width: targetRect.width,
        height: targetRect.height,
      };
    case 'topLeft':
      return { left: 0, top: 0, width: halfW, height: halfH };
    case 'topRight':
      return { left: halfW, top: 0, width: halfW, height: halfH };
    case 'bottomLeft':
      return { left: 0, top: halfH, width: halfW, height: halfH };
    case 'bottomRight':
      return { left: halfW, top: halfH, width: halfW, height: halfH };
  }
}

/**
 * 颜色映射（INV-DND-VSC-03）
 *   - 边缘（left/right/up/down/4 角）→ blue
 *   - 中心 → green
 *   - denied → gray（覆盖其他颜色）
 */
export function computePreviewColor(zone: DropZone, denied = false): 'blue' | 'green' | 'gray' {
  if (denied) return 'gray';
  if (zone === 'center') return 'green';
  return 'blue';
}

/**
 * 边框样式映射
 *   - denied → dashed
 *   - 其他 → solid
 */
export function computePreviewBorderStyle(denied: boolean): 'solid' | 'dashed' {
  return denied ? 'dashed' : 'solid';
}

/** 颜色 → tailwind className 映射（静态字符串，确保 Tailwind JIT 能识别） */
function getColorClasses(color: 'blue' | 'green' | 'gray'): string {
  if (color === 'blue') return 'border-blue-500 bg-blue-500/30';
  if (color === 'green') return 'border-green-500 bg-green-500/30';
  return 'border-gray-400 bg-gray-200/30';
}

/**
 * 完整 SplitPreviewModel 构造（供 test 与组件复用）
 */
export function buildSplitPreviewModel(
  targetRect: DOMRect,
  zone: DropZone,
  denied = false,
): SplitPreviewModel {
  return {
    position: computePreviewRect(targetRect, zone),
    color: computePreviewColor(zone, denied),
    borderStyle: computePreviewBorderStyle(denied),
    zIndex: 50,
  };
}

/**
 * SplitPreview 组件 — Portal 挂载，由 DropOverlay 内部渲染
 */
export function SplitPreview({ targetRect, zone, denied = false }: SplitPreviewProps) {
  if (!targetRect || !zone) return null;

  const model = buildSplitPreviewModel(targetRect, zone, denied);
  const colorClass = getColorClasses(model.color);
  const borderClass = model.borderStyle === 'dashed' ? 'border-dashed' : 'border-solid';

  const style: CSSProperties = {
    left: `${model.position.left}px`,
    top: `${model.position.top}px`,
    width: `${model.position.width}px`,
    height: `${model.position.height}px`,
    zIndex: model.zIndex,
  };

  return (
    <div
      data-component="split-preview"
      data-testid={`split-preview-${zone}`}
      data-denied={denied}
      className={`fixed pointer-events-none border-2 rounded-md ${borderClass} ${colorClass} transition-all duration-100`}
      style={style}
      aria-hidden="true"
    />
  );
}
