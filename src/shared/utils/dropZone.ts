// src/shared/utils/dropZone.ts
// 九宫格几何计算算法
// 与 contracts/domain-models.md §6.5 + §C14.4 对齐
//
// P0 修复 (2026-07-07):
//   - 增加 feasibilityRect 可选参数：
//     - zone 计算用 zoneRect (drop target 自身的尺寸)
//     - denied 检查用 feasibilityRect (通常是父容器，确保小目标也能分屏)
//
// C14 增量 (2026-07-07):
//   - 增加 thresholds 可选参数（vscode 25%/75% 默认值，对齐 vscode DnD 行为）
//   - 增加 validateThresholds 函数（阈值范围 + 单调性校验）
//   - 增加 DEFAULT_THRESHOLDS 引用（来自 @shared/types/workbench）

import type { DropZone } from '@shared/types/workbench';
import {
  DEFAULT_THRESHOLDS,
  type DropZoneThresholds,
} from '@shared/types/workbench';

export interface DropZoneResult {
  zone: DropZone;
  /** 是否因尺寸不足被拒绝 */
  denied: boolean;
}

/**
 * 校验阈值参数合法性（V-DND-THRESH-01）
 * @returns null 表示合法；否则返回错误描述
 */
export function validateThresholds(t: DropZoneThresholds): string | null {
  if (typeof t.colLeft !== 'number' || t.colLeft <= 0 || t.colLeft >= 1) {
    return `colLeft must be in (0, 1), got ${t.colLeft}`;
  }
  if (typeof t.colRight !== 'number' || t.colRight <= 0 || t.colRight >= 1) {
    return `colRight must be in (0, 1), got ${t.colRight}`;
  }
  if (typeof t.rowTop !== 'number' || t.rowTop <= 0 || t.rowTop >= 1) {
    return `rowTop must be in (0, 1), got ${t.rowTop}`;
  }
  if (typeof t.rowBottom !== 'number' || t.rowBottom <= 0 || t.rowBottom >= 1) {
    return `rowBottom must be in (0, 1), got ${t.rowBottom}`;
  }
  if (t.colLeft >= t.colRight) {
    return `colLeft (${t.colLeft}) must be < colRight (${t.colRight})`;
  }
  if (t.rowTop >= t.rowBottom) {
    return `rowTop (${t.rowTop}) must be < rowBottom (${t.rowBottom})`;
  }
  return null;
}

/**
 * 计算鼠标在 drop 目标内的落点区域 + 可行性检查。
 * @param clientX - 鼠标 X 坐标 (dragover.clientX)
 * @param clientY - 鼠标 Y 坐标 (dragover.clientY)
 * @param rect - drop 目标 zoneRect（用于 9 宫格分区）
 * @param feasibilityRect - 可选，用于 denied 检查（默认用 rect）
 *                          小目标元素（如 Tab 120x30）应传父容器 rect
 *                          因为实际分屏发生在 Leaf 级别，不在 Tab 自身
 * @param thresholds - C14 增量：阈值配置（默认 25%/75%，对齐 vscode）
 * @param minWidth - 最小分屏宽度 (默认 300)
 * @param minHeight - 最小分屏高度 (默认 200)
 */
export function computeDropZone(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  feasibilityRect?: DOMRect,
  thresholds: DropZoneThresholds = DEFAULT_THRESHOLDS,
  minWidth = 300,
  minHeight = 200
): DropZoneResult {
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const w = rect.width;
  const h = rect.height;

  // 3×3 分区（使用 thresholds 而非硬编码 0.33/0.66）
  const col = x < w * thresholds.colLeft ? 0 : x < w * thresholds.colRight ? 1 : 2; // 0=左, 1=中, 2=右
  const row = y < h * thresholds.rowTop ? 0 : y < h * thresholds.rowBottom ? 1 : 2; // 0=上, 1=中, 2=下

  const zoneMap: DropZone[][] = [
    ['topLeft', 'up', 'topRight'],
    ['left', 'center', 'right'],
    ['bottomLeft', 'down', 'bottomRight'],
  ];

  const zone = zoneMap[row][col];

  // 边界拒绝：分屏操作需要目标 Leaf 足够大
  // 用 feasibilityRect 判断（小目标元素 drop 时，父容器的大小才是分屏能否成功的关键）
  const feasRect = feasibilityRect ?? rect;
  const needsSplit = zone !== 'center';

  if (needsSplit) {
    const isHorizontalZone = ['left', 'right'].includes(zone);
    const isVerticalZone = ['up', 'down'].includes(zone);
    const isCornerZone = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'].includes(zone);

    if (isHorizontalZone && feasRect.width < minWidth * 2) {
      return { zone, denied: true };
    }
    if (isVerticalZone && feasRect.height < minHeight * 2) {
      return { zone, denied: true };
    }
    // 四角：topLeft/topRight 按 up 处理, bottomLeft/bottomRight 按 down 处理
    if (isCornerZone && feasRect.height < minHeight * 2) {
      return { zone, denied: true };
    }
  }

  return { zone, denied: false };
}

/** 四角映射到主边 */
export function normalizeZone(
  zone: DropZone
): 'center' | 'left' | 'right' | 'up' | 'down' {
  if (zone === 'center') return 'center';

  const map: Record<string, 'left' | 'right' | 'up' | 'down'> = {
    left: 'left',
    right: 'right',
    up: 'up',
    down: 'down',
    topLeft: 'up',
    topRight: 'up',
    bottomLeft: 'down',
    bottomRight: 'down',
  };

  return map[zone] ?? 'up';
}
