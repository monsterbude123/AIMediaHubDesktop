// src/components/layout/DropZoneOverlay.tsx
// 拖拽九宫格覆盖层
// Design §2 — 3×3 CSS Grid overlay，高亮当前 hover 的格子

import type { DropZone } from '@shared/types/workbench';

interface DropZoneOverlayProps {
  zone: DropZone;
  denied: boolean;
}

export default function DropZoneOverlay({ zone, denied }: DropZoneOverlayProps) {
  return (
    <div
      className="absolute inset-0 z-20 pointer-events-none"
      style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 1fr',
        gridTemplateRows: '1fr 1fr 1fr',
      }}
    >
      {ZONES.map((z) => (
        <div
          key={z}
          className={`border transition-colors duration-100 ${
            z === zone
              ? denied
                ? 'bg-gray-500/20 border-gray-400 border-dashed'
                : 'bg-primary/20 border-primary border-2'
              : 'border-transparent'
          }`}
        >
          {z === zone && (
            <div className="flex items-center justify-center h-full">
              <span
                className={`text-xs font-medium px-2 py-1 rounded ${
                  denied
                    ? 'bg-gray-500/40 text-gray-300'
                    : 'bg-primary/80 text-primary-foreground'
                }`}
              >
                {denied ? '空间不足' : getZoneLabel(z)}
              </span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

const ZONES: DropZone[] = [
  'topLeft',
  'up',
  'topRight',
  'left',
  'center',
  'right',
  'bottomLeft',
  'down',
  'bottomRight',
];

function getZoneLabel(zone: DropZone): string {
  switch (zone) {
    case 'center':
      return '合并';
    case 'left':
      return '← 分屏';
    case 'right':
      return '分屏 →';
    case 'up':
      return '↑ 分屏';
    case 'down':
      return '↓ 分屏';
    case 'topLeft':
      return '↑ 分屏';
    case 'topRight':
      return '↑ 分屏';
    case 'bottomLeft':
      return '↓ 分屏';
    case 'bottomRight':
      return '↓ 分屏';
  }
}
