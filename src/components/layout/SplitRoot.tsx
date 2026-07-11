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
          {/* Bug 2 修复 (2026-07-08): wrapper div 添加 flex flex-col
              - 修复前 wrapper 只有 overflow-hidden + flex:1 + flexBasis:0
              - TabPane 内的 flex-1 在非 flex 父元素下失效，嵌套分屏新面板高度坍缩
              - 用户看到 bg-background (#020617) 深色 → "二次分屏黑屏"
              - 修复后 wrapper 是 flex 容器，TabPane 的 flex-1 生效，填满整个 wrapper */}
          <div
            className="flex flex-col overflow-hidden"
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
  // 注意: 不要用 useWorkbenchStore hook 拿 setSplitSizes 然后闭包捕获, 因为 vi.spyOn 可能在 hook
  // 订阅之后才包装函数, 闭包里的引用会过期. 改在事件处理器内 getState() 实时取最新函数.
  const isHorizontal = direction === 'horizontal';
  const rafRef = useRef<number | null>(null);
  const startPosRef = useRef<number>(0);
  const startSizesRef = useRef<number[]>([...sizes]);
  // Bug 2 修复 (2026-07-09): mousedown 时一次性确定 split 容器并缓存 clientWidth/Height
  //   - 修复前 mousemove 期间用 ev.target.closest('.flex')?.clientWidth 不稳定
  //     - ev.target 在 mousemove 时会切到子元素, closest 找到的可能不是 split 容器
  //     - 每次 raf 都读 clientWidth 触发 reflow, 视觉抖动
  //     - 找不到容器时 fallback `?? 800/600` 是硬编码错误值
  //   - 修复后: mousedown 用 e.currentTarget.parentElement 锁定 split 容器, 缓存尺寸
  //     - mousemove 直接用 ref 不读 DOM, 无 reflow
  //     - 找不到容器 / 尺寸 <= 0 → 放弃整个拖拽, 不调 setSplitSizes
  const containerSizeRef = useRef<number>(0);
  // 拖拽中标记 (false = 放弃拖拽, mousemove 短路)
  const draggingRef = useRef<boolean>(false);
  // 记录最近一次 RAF 写出的 sizes (供 mouseup 归一化)
  const lastSizesRef = useRef<number[]>([...sizes]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      startPosRef.current = isHorizontal ? e.clientX : e.clientY;
      startSizesRef.current = [...sizes];
      lastSizesRef.current = [...sizes];

      // mousedown 时一次性锁定 split 容器 (handle 的父元素即 split 外层 div) + 缓存尺寸
      const container = e.currentTarget.parentElement;
      if (!container) {
        draggingRef.current = false;
        return;
      }
      const size = isHorizontal ? container.clientWidth : container.clientHeight;
      if (size <= 0) {
        draggingRef.current = false;
        return;
      }
      draggingRef.current = true;
      containerSizeRef.current = size;

      const handleMouseMove = (ev: MouseEvent) => {
        if (!draggingRef.current) return;
        if (rafRef.current !== null) return;
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          const currentPos = isHorizontal ? ev.clientX : ev.clientY;
          const delta = currentPos - startPosRef.current;
          // 直接用 mousedown 缓存的尺寸, 整个拖拽期间不读 DOM → 无 reflow
          const containerSize = containerSizeRef.current;
          if (containerSize <= 0) return;

          // 将 delta 转换为百分比
          const deltaPercent = (delta / containerSize) * 100;

          const newSizes = [...startSizesRef.current];
          newSizes[childIndex] = Math.max(10, newSizes[childIndex] + deltaPercent);
          newSizes[childIndex + 1] = Math.max(10, newSizes[childIndex + 1] - deltaPercent);

          // 拖拽期间: 不归一化 (避免连续 setSplitSizes + 归一化 + re-render 触发视觉抖动)
          //   - 修复前: 每次 RAF 都归一化, 1次拖拽 N 个 RAF → N 次 store 写入 → 视觉抖动
          //   - 修复后: 拖拽期间只写一次 (不归一化), mouseup 统一归一化保证 total=100
          lastSizesRef.current = newSizes;
          // 从 store 实时取 setSplitSizes (确保拿到 vi.spyOn 包装的最新函数, 避免 hook 闭包捕获过期引用)
          useWorkbenchStore.getState().setSplitSizes(splitId, newSizes);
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
        // mouseup 归一化: clamp 后 sizes 总和可能偏离 100, 强制归一化保证 invariant
        if (draggingRef.current) {
          const lastSizes = lastSizesRef.current;
          const total = lastSizes.reduce((a, b) => a + b, 0);
          if (total > 0 && Math.abs(total - 100) > 0.01) {
            const normalized = lastSizes.map((s) => (s / total) * 100);
            useWorkbenchStore.getState().setSplitSizes(splitId, normalized);
          }
        }
        draggingRef.current = false;
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = isHorizontal ? 'col-resize' : 'row-resize';
      document.body.style.userSelect = 'none';
    },
    [isHorizontal, childIndex, sizes, splitId]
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
