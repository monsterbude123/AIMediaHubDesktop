// src/components/layout/TabPane.tsx
// TabPane — 单个 Leaf 的内容容器，含本 Leaf 的迷你 TabBar + ModuleViewRenderer + DnD 落点
// Design §2 — 作为 DnD 落点容器

import { useState, useCallback, useRef, useEffect, Suspense } from 'react';
import type { LeafNode, DropZone as DropZoneType } from '@shared/types/workbench';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import ModuleViewRenderer from './ModuleViewRenderer';
import DropZoneOverlay from './DropZoneOverlay';
import { computeDropZone, normalizeZone } from '@shared/utils/dropZone';

interface TabPaneProps {
  leaf: LeafNode;
}

export default function TabPane({ leaf }: TabPaneProps) {
  const moveTab = useWorkbenchStore((s) => s.moveTab);
  const splitTab = useWorkbenchStore((s) => s.splitTab);
  const draggingTab = useWorkbenchStore((s) => s.draggingTab);
  const setDraggingTab = useWorkbenchStore((s) => s.setDraggingTab);

  const [dropZone, setDropZone] = useState<{
    zone: DropZoneType;
    denied: boolean;
  } | null>(null);

  const paneRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  const activeTab = leaf.tabs.find((t) => t.id === leaf.activeTabId) ?? leaf.tabs[0] ?? null;

  // DnD handlers
  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      if (!draggingTab || !paneRef.current) return;

      // throttle 50ms
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const rect = paneRef.current!.getBoundingClientRect();
        const result = computeDropZone(e.clientX, e.clientY, rect);
        setDropZone({ zone: result.zone, denied: result.denied });
      });
    },
    [draggingTab]
  );

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    // 只在真正离开时清除
    if (paneRef.current && !paneRef.current.contains(e.relatedTarget as Node)) {
      setDropZone(null);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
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

        if (!paneRef.current) return;
        const rect = paneRef.current.getBoundingClientRect();
        const result = computeDropZone(e.clientX, e.clientY, rect);

        if (result.denied) return;

        const normalized = normalizeZone(result.zone);

        if (normalized === 'center') {
          // 合并到目标 TabPane
          if (sourceLeafId !== leaf.id) {
            moveTab(tabId, leaf.id);
          }
          // 同 Leaf 无操作
        } else {
          // 分屏
          splitTab(tabId, leaf.id, result.zone);
        }
      } catch {
        // 解析失败，静默
      }

      setDraggingTab(null);
    },
    [leaf.id, moveTab, splitTab, setDraggingTab]
  );

  // 清理
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div
      ref={paneRef}
      className="flex flex-col flex-1 overflow-hidden relative"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* 模块主视图 */}
      <div className="flex-1 overflow-auto">
        {activeTab ? (
          <Suspense
            fallback={
              <div className="flex items-center justify-center h-full text-muted-foreground">
                加载中...
              </div>
            }
          >
            <ModuleViewRenderer moduleId={activeTab.moduleId} tabId={activeTab.id} />
          </Suspense>
        ) : (
          <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
            没有打开的标签页
          </div>
        )}
      </div>

      {/* DropZone Overlay */}
      {draggingTab && dropZone && (
        <DropZoneOverlay zone={dropZone.zone} denied={dropZone.denied} />
      )}
    </div>
  );
}
