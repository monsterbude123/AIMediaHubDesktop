// src/components/diagnostic/DiagnosticHealthGrid.tsx
// Phase D: 响应式 HealthGrid — 桌面 3 列 / 移动 2 列
// tasks.md D4.4: Mobile <768px → HealthGrid 2×3

import { type ReactNode } from 'react';
import { useLayoutStore } from '@shared/stores/layoutStore';

export interface DiagnosticHealthGridProps {
  children: ReactNode;
  /** 桌面断点（≥1280）列数 */
  desktopCols?: number;
  /** 窄桌面（1024–1279）列数 */
  narrowCols?: number;
  /** 平板（768–1023）列数 */
  tabletCols?: number;
  /** 移动（<768）列数 */
  mobileCols?: number;
  className?: string;
}

export default function DiagnosticHealthGrid({
  children,
  desktopCols = 3,
  narrowCols = 3,
  tabletCols = 2,
  mobileCols = 2,
  className = '',
}: DiagnosticHealthGridProps) {
  const breakpoint = useLayoutStore((s) => s.breakpoint);

  const isDesktopWide = breakpoint === 'desktop' && window.innerWidth >= 1280;
  const isDesktopNarrow = breakpoint === 'desktop' && window.innerWidth < 1280;
  const isTablet = breakpoint === 'tablet';

  const cols = isDesktopWide ? desktopCols : isDesktopNarrow ? narrowCols : isTablet ? tabletCols : mobileCols;

  return (
    <div
      className={`grid gap-3 ${className}`}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      data-testid="diagnostic-health-grid"
      data-cols={cols}
    >
      {children}
    </div>
  );
}
