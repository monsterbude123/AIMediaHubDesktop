// src/shared/hooks/useDragTab.ts
// Tab 拖拽 Hook — 封装 Tab 拖拽的完整生命周期
// Design §4.2

import { useCallback, useRef } from 'react';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import type { Tab, DropZone } from '@shared/types/workbench';
import { computeDropZone } from '@shared/utils/dropZone';

interface UseDragTabReturn {
  dragState: {
    isDragging: boolean;
    draggingTab: { tabId: string; leafId: string; moduleId: string } | null;
    dropZone: { zone: DropZone; targetLeafId: string; denied: boolean } | null;
  };
  onDragStart: (e: React.DragEvent, tab: Tab, leafId: string) => void;
  onDragOver: (e: React.DragEvent, leafId: string) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent, leafId: string) => void;
  onDragEnd: () => void;
}

export function useDragTab(): UseDragTabReturn {
  const draggingTab = useWorkbenchStore((s) => s.draggingTab);
  const dropZone = useWorkbenchStore((s) => s.dropZone);
  const setDraggingTab = useWorkbenchStore((s) => s.setDraggingTab);
  const setDropZone = useWorkbenchStore((s) => s.setDropZone);
  const moveTab = useWorkbenchStore((s) => s.moveTab);
  const splitTab = useWorkbenchStore((s) => s.splitTab);

  const rafRef = useRef<number | null>(null);

  const onDragStart = useCallback(
    (e: React.DragEvent, tab: Tab, leafId: string) => {
      e.dataTransfer.setData(
        'application/x-workbench-tab',
        JSON.stringify({ tabId: tab.id, sourceLeafId: leafId, moduleId: tab.moduleId })
      );
      e.dataTransfer.effectAllowed = 'move';

      // 创建 ghost
      const ghost = (e.target as HTMLElement).cloneNode(true) as HTMLElement;
      ghost.style.opacity = '0.8';
      ghost.style.position = 'absolute';
      ghost.style.top = '-9999px';
      ghost.style.boxShadow = '0 4px 12px rgba(0,0,0,0.3)';
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, 20, 20);
      setTimeout(() => {
        if (document.body.contains(ghost)) {
          document.body.removeChild(ghost);
        }
      }, 0);

      setDraggingTab({ tabId: tab.id, leafId, moduleId: tab.moduleId });
    },
    [setDraggingTab]
  );

  const onDragOver = useCallback(
    (e: React.DragEvent, leafId: string) => {
      e.preventDefault();
      if (!draggingTab) return;

      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const target = e.currentTarget as HTMLElement;
        const rect = target.getBoundingClientRect();
        const result = computeDropZone(e.clientX, e.clientY, rect);
        setDropZone({
          zone: result.zone,
          targetLeafId: leafId,
          denied: result.denied,
        });
      });
    },
    [draggingTab, setDropZone]
  );

  const onDragLeave = useCallback(
    (e: React.DragEvent) => {
      const target = e.currentTarget as HTMLElement;
      if (!target.contains(e.relatedTarget as Node)) {
        setDropZone(null);
      }
    },
    [setDropZone]
  );

  const onDrop = useCallback(
    (e: React.DragEvent, leafId: string) => {
      e.preventDefault();
      setDropZone(null);

      const rawData = e.dataTransfer.getData('application/x-workbench-tab');
      if (!rawData) return;

      try {
        const { tabId, sourceLeafId } = JSON.parse(rawData) as {
          tabId: string;
          sourceLeafId: string;
          moduleId: string;
        };

        const target = e.currentTarget as HTMLElement;
        const rect = target.getBoundingClientRect();
        const result = computeDropZone(e.clientX, e.clientY, rect);

        if (result.denied) return;

        if (result.zone === 'center') {
          if (sourceLeafId !== leafId) {
            moveTab(tabId, leafId);
          }
        } else {
          splitTab(tabId, leafId, result.zone);
        }
      } catch {
        // 解析失败
      }

      setDraggingTab(null);
    },
    [setDropZone, moveTab, splitTab, setDraggingTab]
  );

  const onDragEnd = useCallback(() => {
    setDraggingTab(null);
    setDropZone(null);
  }, [setDraggingTab, setDropZone]);

  return {
    dragState: {
      isDragging: draggingTab !== null,
      draggingTab,
      dropZone,
    },
    onDragStart,
    onDragOver,
    onDragLeave,
    onDrop,
    onDragEnd,
  };
}
