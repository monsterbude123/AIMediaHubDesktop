// src/components/layout/SplitResizeHandle.tsx
// Phase 3: 分屏分隔线 — 独立组件
// props → modular. mouse/drag → self-contained. zero-DOM-reflow resize.

import { useCallback, useRef, useEffect } from 'react';

interface SplitResizeHandleProps {
  splitId: string;
  childIndex: number;
  direction: 'horizontal' | 'vertical';
  sizes: number[];
  onSetSplitSizes: (splitId: string, sizes: number[]) => void;
}

export default function SplitResizeHandle({
  splitId,
  childIndex,
  direction,
  sizes,
  onSetSplitSizes,
}: SplitResizeHandleProps) {
  const isHorizontal = direction === 'horizontal';
  const rafRef = useRef<number | null>(null);
  const startPosRef = useRef<number>(0);
  const startSizesRef = useRef<number[]>([...sizes]);
  const containerSizeRef = useRef<number>(0);
  const draggingRef = useRef<boolean>(false);
  const lastSizesRef = useRef<number[]>([...sizes]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      startPosRef.current = isHorizontal ? e.clientX : e.clientY;
      startSizesRef.current = [...sizes];
      lastSizesRef.current = [...sizes];

      const container = e.currentTarget.parentElement;
      if (!container) return;
      const size = isHorizontal ? container.clientWidth : container.clientHeight;
      if (size <= 0) return;
      draggingRef.current = true;
      containerSizeRef.current = size;

      const handleMouseMove = (ev: MouseEvent) => {
        if (!draggingRef.current) return;
        if (rafRef.current !== null) return;
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          const currentPos = isHorizontal ? ev.clientX : ev.clientY;
          const delta = currentPos - startPosRef.current;
          const containerSize = containerSizeRef.current;
          if (containerSize <= 0) return;

          const deltaPercent = (delta / containerSize) * 100;
          const newSizes = [...startSizesRef.current];
          newSizes[childIndex] = Math.max(10, newSizes[childIndex] + deltaPercent);
          newSizes[childIndex + 1] = Math.max(10, newSizes[childIndex + 1] - deltaPercent);

          lastSizesRef.current = newSizes;
          onSetSplitSizes(splitId, newSizes);
        });
      };

      const handleMouseUp = () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        if (draggingRef.current) {
          const lastSizes = lastSizesRef.current;
          const total = lastSizes.reduce((a, b) => a + b, 0);
          if (total > 0 && Math.abs(total - 100) > 0.01) {
            const normalized = lastSizes.map((s) => (s / total) * 100);
            onSetSplitSizes(splitId, normalized);
          }
        }
        draggingRef.current = false;
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = isHorizontal ? 'col-resize' : 'row-resize';
      document.body.style.userSelect = 'none';
    },
    [isHorizontal, childIndex, sizes, splitId, onSetSplitSizes],
  );

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const containerClasses = isHorizontal
    ? 'w-1.5 flex justify-center cursor-col-resize group shrink-0 z-10'
    : 'h-1.5 flex items-center cursor-row-resize group shrink-0 z-10';

  const barClasses = isHorizontal
    ? 'w-0.5 h-full rounded-full bg-border group-hover:bg-primary/60 transition-colors'
    : 'h-0.5 w-full rounded-full bg-border group-hover:bg-primary/60 transition-colors';

  return (
    <div
      className={containerClasses}
      onMouseDown={handleMouseDown}
      role="separator"
      aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
    >
      <div className={barClasses} />
    </div>
  );
}
