// src/components/layout/SplitRoot.tsx
// 递归分屏树渲染器
// Design §2 — 递归渲染 SplitNode: Leaf → TabPane, Split → flex row/column + 递归 children + ResizeHandle

import { Fragment, useCallback, useRef, useEffect } from 'react';
import type { SplitNode } from '@shared/types/workbench';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import TabPane from './TabPane';

interface SplitRootProps {
  node: SplitNode;
}

export default function SplitRoot({ node }: SplitRootProps) {
  if (node.type === 'leaf') {
    return <TabPane leaf={node} />;
  }

  // SplitBranch
  return (
    <div
      className="flex flex-1 overflow-hidden"
      style={{ flexDirection: node.direction === 'row' ? 'row' : 'column' }}
    >
      {node.children.map((child, i) => (
        <Fragment key={child.id}>
          <div
            className="overflow-hidden"
            style={{
              flex: node.sizes[i] ?? 1,
              flexBasis: 0,
            }}
          >
            <SplitRoot node={child} />
          </div>
          {i < node.children.length - 1 && (
            <SplitResizeHandle
              splitId={node.id}
              childIndex={i}
              direction={node.direction === 'row' ? 'horizontal' : 'vertical'}
              sizes={node.sizes}
            />
          )}
        </Fragment>
      ))}
    </div>
  );
}

// ── SplitResizeHandle — 分屏分隔线（与 ResizeHandle 不同，需要更新 sizes） ──

interface SplitResizeHandleProps {
  splitId: string;
  childIndex: number;
  direction: 'horizontal' | 'vertical';
  sizes: number[];
}

function SplitResizeHandle({
  splitId,
  childIndex,
  direction,
  sizes,
}: SplitResizeHandleProps) {
  const setSplitSizes = useWorkbenchStore((s) => s.setSplitSizes);
  const isHorizontal = direction === 'horizontal';
  const rafRef = useRef<number | null>(null);
  const startPosRef = useRef<number>(0);
  const startSizesRef = useRef<number[]>([...sizes]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      startPosRef.current = isHorizontal ? e.clientX : e.clientY;
      startSizesRef.current = [...sizes];

      const handleMouseMove = (ev: MouseEvent) => {
        if (rafRef.current !== null) return;
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          const currentPos = isHorizontal ? ev.clientX : ev.clientY;
          const delta = currentPos - startPosRef.current;

          // 将 delta 转换为百分比
          const containerSize = isHorizontal
            ? (ev.target as HTMLElement).closest('.flex')?.clientWidth ?? 800
            : (ev.target as HTMLElement).closest('.flex')?.clientHeight ?? 600;

          const deltaPercent = (delta / containerSize) * 100;

          const newSizes = [...startSizesRef.current];
          newSizes[childIndex] = Math.max(10, newSizes[childIndex] + deltaPercent);
          newSizes[childIndex + 1] = Math.max(10, newSizes[childIndex + 1] - deltaPercent);

          // 归一化保证总和 100
          const total = newSizes.reduce((a, b) => a + b, 0);
          if (total > 0) {
            for (let i = 0; i < newSizes.length; i++) {
              newSizes[i] = (newSizes[i] / total) * 100;
            }
          }

          setSplitSizes(splitId, newSizes);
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
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = isHorizontal ? 'col-resize' : 'row-resize';
      document.body.style.userSelect = 'none';
    },
    [isHorizontal, childIndex, sizes, splitId, setSplitSizes]
  );

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const containerClasses = isHorizontal
    ? 'w-1.5 -mx-0.5 flex justify-center cursor-col-resize group shrink-0 z-10'
    : 'h-1.5 -my-0.5 flex items-center cursor-row-resize group shrink-0 z-10';

  return (
    <div
      className={containerClasses}
      onMouseDown={handleMouseDown}
      role="separator"
      aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
    >
      <div
        className={`rounded-full bg-border group-hover:bg-primary/60 transition-colors ${
          isHorizontal ? 'w-1 min-h-6' : 'h-1 min-w-6'
        }`}
      />
    </div>
  );
}
