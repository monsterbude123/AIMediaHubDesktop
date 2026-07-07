// src/shared/utils/dropZone.ts
// 九宫格几何计算算法
// 与 contracts/domain-models.md §6.5 对齐

import type { DropZone } from '@shared/types/workbench';

export interface DropZoneResult {
  zone: DropZone;
  /** 是否因尺寸不足被拒绝 */
  denied: boolean;
}

/**
 * 计算鼠标在 TabPane 内的落点区域。
 * @param clientX - 鼠标 X 坐标 (dragover.clientX)
 * @param clientY - 鼠标 Y 坐标 (dragover.clientY)
 * @param rect - 目标 TabPane 的 getBoundingClientRect()
 * @param minWidth - 最小分屏宽度 (默认 300)
 * @param minHeight - 最小分屏高度 (默认 200)
 */
export function computeDropZone(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  minWidth = 300,
  minHeight = 200
): DropZoneResult {
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const w = rect.width;
  const h = rect.height;

  // 3×3 分区
  const col = x < w * 0.33 ? 0 : x < w * 0.66 ? 1 : 2; // 0=左, 1=中, 2=右
  const row = y < h * 0.33 ? 0 : y < h * 0.66 ? 1 : 2; // 0=上, 1=中, 2=下

  const zoneMap: DropZone[][] = [
    ['topLeft', 'up', 'topRight'],
    ['left', 'center', 'right'],
    ['bottomLeft', 'down', 'bottomRight'],
  ];

  const zone = zoneMap[row][col];

  // 边界拒绝：分屏操作需要目标 Leaf 足够大
  const needsSplit = zone !== 'center';

  if (needsSplit) {
    const isHorizontalZone = ['left', 'right'].includes(zone);
    const isVerticalZone = ['up', 'down'].includes(zone);
    const isCornerZone = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'].includes(zone);

    if (isHorizontalZone && w < minWidth * 2) {
      return { zone, denied: true };
    }
    if (isVerticalZone && h < minHeight * 2) {
      return { zone, denied: true };
    }
    // 四角：topLeft/topRight 按 up 处理, bottomLeft/bottomRight 按 down 处理
    if (isCornerZone && h < minHeight * 2) {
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
