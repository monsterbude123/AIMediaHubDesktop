// src/components/layout/ResizeHandle.tsx
// 可拖拽调整面板尺寸的分隔线
// Design §2 — Props: direction, onResize, onResizeEnd, minSize, maxSize

import { useCallback, useRef, useEffect } from 'react';

interface ResizeHandleProps {
  /** 拖拽方向 */
  direction: 'horizontal' | 'vertical';
  /** 拖拽增量回调 (delta px) */
  onResize: (delta: number) => void;
  /** 拖拽结束回调 */
  onResizeEnd?: () => void;
  /** 最小尺寸 (clamp) */
  minSize?: number;
  /** 最大尺寸 (clamp) */
  maxSize?: number;
}

export default function ResizeHandle({
  direction,
  onResize,
  onResizeEnd,
}: ResizeHandleProps) {
  const rafRef = useRef<number | null>(null);
  const lastPosRef = useRef<number | null>(null);

  const isHorizontal = direction === 'horizontal';

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const initialPos = isHorizontal ? e.clientX : e.clientY;
      lastPosRef.current = initialPos;

      const handleMouseMove = (ev: MouseEvent) => {
        if (lastPosRef.current === null) return;
        const currentPos = isHorizontal ? ev.clientX : ev.clientY;
        const delta = currentPos - lastPosRef.current;
        lastPosRef.current = currentPos;

        // requestAnimationFrame 节流
        if (rafRef.current !== null) return;
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          onResize(delta);
        });
      };

      const handleMouseUp = () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        lastPosRef.current = null;
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        onResizeEnd?.();

        // Dispatch layout:resize event
        try {
          window.dispatchEvent(
            new CustomEvent('workbench:layout:resize', {
              detail: {
                event: 'workbench:layout:resize',
                panel: 'sidebar', // 由调用方覆盖，此处为通用事件
                size: 0,
                timestamp: new Date().toISOString(),
              },
            })
          );
        } catch {
          // 静默
        }
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = isHorizontal ? 'col-resize' : 'row-resize';
      document.body.style.userSelect = 'none';
    },
    [isHorizontal, onResize, onResizeEnd]
  );

  // 双击重置
  const handleDoubleClick = useCallback(() => {
    // 重置由调用方处理
    onResizeEnd?.();
  }, [onResizeEnd]);

  // 清理
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  // 热区 12px（4px 可视 + ::before/::after 各 4px）
  const barClasses = isHorizontal
    ? 'w-1 hover:w-1.5 transition-all cursor-col-resize'
    : 'h-1 hover:h-1.5 transition-all cursor-row-resize';

  const containerClasses = isHorizontal
    ? 'w-3 -mx-1.5 flex justify-center cursor-col-resize group shrink-0'
    : 'h-3 -my-1.5 flex items-center cursor-row-resize group shrink-0';

  return (
    <div
      className={containerClasses}
      onMouseDown={handleMouseDown}
      onDoubleClick={handleDoubleClick}
      role="separator"
      aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
      aria-label={`${isHorizontal ? '垂直' : '水平'}分隔线，拖拽调整尺寸`}
    >
      <div
        className={`${barClasses} rounded-full bg-border group-hover:bg-primary/60 transition-colors`}
        style={isHorizontal ? { width: 4, minHeight: 24 } : { height: 4, minWidth: 24 }}
      />
    </div>
  );
}
