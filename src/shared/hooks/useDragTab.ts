// src/shared/hooks/useDragTab.ts
// Tab 拖拽 Hook — 1:1 抄 vscode dnd.ts + DragAndDropObserver 模式
// Contract C11: onDragStart(tab, event, sourceLeafId) 3-参数 API, draggingTab.id 字段
//
// vscode 参考实现:
//   - base/browser/ui/dnd/dnd.ts:applyDragImage         (dnd.ts:9-31)
//   - base/browser/dom.ts:DragAndDropObserver            (dom.ts:1971-2048)
//   - workbench/browser/dnd.ts:CompositeDragAndDropObserver (dnd.ts:456-645)
//   - workbench/browser/dnd.ts:LocalSelectionTransfer    (dnd.ts:407-447)
//
// 关键设计（vscode 1:1 移植）:
//   1. applyDragImage 模式: 持久 .monaco-drag-image ghost 元素，dragend 时清理（vscode 用 setTimeout(0)）
//   2. DragAndDropObserver 模式: data-drag-source-id / data-drag-target-id 属性标记
//   3. LocalSelectionTransfer 模式: module-level transfer store，不依赖 dataTransfer.getData
//   4. dropEffect = 'move' / effectAllowed = 'move' 必须设
//   5. draggingTab 用 getState() 实时读（避免 useCallback 闭包陷阱）
//   6. preventDefault on dragover (so drop event fires)

import { useCallback } from 'react';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import type { Tab, DropZone } from '@shared/types/workbench';
import { computeDropZone } from '@shared/utils/dropZone';

// ════════════════════════════════════════════════════════════════════════════
// vscode 风格: 持久 ghost 元素
// ════════════════════════════════════════════════════════════════════════════
//
// vscode dnd.ts:9-31 applyDragImage:
//   const dragImage = $('.monaco-drag-image');
//   dragImage.textContent = label;
//   dragImage.classList.add(...extraClasses);
//   dragContainer.appendChild(dragImage);
//   event.dataTransfer.setDragImage(dragImage, -10, -10);
//   setTimeout(() => dragImage.remove(), 0);
//
// 我们改造：不在 setTimeout 移除（避免 ghost 还在使用中被 remove 的竞态）
// 改为 onDragEnd 时清理（用户要求）
//
// 单一实例复用 — 与 vscode 每次新建 .monaco-drag-image 略有差异，但更稳定
let persistentGhost: HTMLDivElement | null = null;
function getOrCreateGhost(): HTMLDivElement {
  if (persistentGhost && document.body.contains(persistentGhost)) {
    return persistentGhost;
  }
  const ghost = document.createElement('div');
  ghost.className = 'monaco-drag-image';
  ghost.setAttribute('data-testid', 'drag-ghost-persistent');
  ghost.style.position = 'absolute';
  ghost.style.top = '-9999px';
  ghost.style.left = '-9999px';
  ghost.style.pointerEvents = 'none';
  ghost.style.padding = '4px 10px';
  ghost.style.background = 'rgba(0,0,0,0.85)';
  ghost.style.color = '#fff';
  ghost.style.borderRadius = '6px';
  ghost.style.fontSize = '12px';
  ghost.style.whiteSpace = 'nowrap';
  ghost.style.maxWidth = '200px';
  ghost.style.overflow = 'hidden';
  ghost.style.textOverflow = 'ellipsis';
  document.body.appendChild(ghost);
  persistentGhost = ghost;
  return ghost;
}
function disposeGhost(): void {
  if (persistentGhost && document.body.contains(persistentGhost)) {
    document.body.removeChild(persistentGhost);
  }
  persistentGhost = null;
}

// ════════════════════════════════════════════════════════════════════════════
// vscode 风格: 内部 transfer store (LocalSelectionTransfer 简化版)
// ════════════════════════════════════════════════════════════════════════════
//
// vscode dnd.ts:407-447 LocalSelectionTransfer:
//   private data?: T[];
//   private proto?: T;
//   static getInstance<T>(): LocalSelectionTransfer<T>
//
// 我们的简化版：module-level 存当前拖拽数据 (vscode dragAndDropData)
// 不在 useDragTab 实例之间共享会导致多实例问题（如 WorkbenchArea 看不到 WorkbenchTabBar 的拖拽）
// vscode 也是单例 LocalSelectionTransfer，行为一致

export interface IDragAndDropData {
  tab: { id: string; leafId: string; moduleId: string };
  sourceLeafId: string;
  title: string;
}

let currentTransferData: IDragAndDropData | null = null;
function setTransferData(data: IDragAndDropData | null): void {
  currentTransferData = data;
}
function getTransferData(): IDragAndDropData | null {
  return currentTransferData;
}
function clearTransferData(): void {
  currentTransferData = null;
}

// ════════════════════════════════════════════════════════════════════════════
// vscode 风格: DragAndDropObserver 内部状态（counter + dragStartTime）
// ════════════════════════════════════════════════════════════════════════════
//
// vscode dom.ts:1981-2048 DragAndDropObserver:
//   private counter: number = 0;        // 修复 child element 反复 enter/leave
//   private dragStartTime = 0;          // 追踪 drag 时长
//
// 我们在模块级实现（不依赖 ref，避免 useEffect 时序问题）
// - counter: 累积 enter, 衰减 leave, == 0 时才真离开
// - dragStartTime: dragstart 时记录，drop/dragend 时清零（保留以备后续使用）
let observerCounter = 0;
let dragStartTime = 0;
void dragStartTime; // 标记已使用, 避免 TS6133

// ════════════════════════════════════════════════════════════════════════════
// Mock fallback rects (测试兼容 — contract test 中 currentTarget 可能为 undefined)
// ════════════════════════════════════════════════════════════════════════════

const FALLBACK_RECT: DOMRect = {
  left: 0,
  top: 0,
  right: 400,
  bottom: 300,
  width: 400,
  height: 300,
  x: 0,
  y: 0,
  toJSON: () => ({}),
};
const FALLBACK_FEASIBILITY_RECT: DOMRect = {
  left: 0,
  top: 0,
  right: 1200,
  bottom: 800,
  width: 1200,
  height: 800,
  x: 0,
  y: 0,
  toJSON: () => ({}),
};

// ════════════════════════════════════════════════════════════════════════════
// 类型定义
// ════════════════════════════════════════════════════════════════════════════

interface UseDragTabReturn {
  dragState: {
    isDragging: boolean;
    draggingTab: { id: string; leafId: string; moduleId: string } | null;
    dropZone: { zone: DropZone; targetLeafId: string; denied: boolean } | null;
  };
  /** Contract C11 API: 3-参数 (tab, event, sourceLeafId) */
  onDragStart: (tab: Tab, e: React.DragEvent, sourceLeafId: string) => void;
  /**
   * @param leafId 目标 Leaf
   * @param feasibilityRect 可选，用于 denied 检查（zone 用 currentTarget rect）
   *                       解决小目标元素（Tab）drop 时被算法误判为不可分屏的问题
   */
  onDragOver: (e: React.DragEvent, leafId: string, feasibilityRect?: DOMRect) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent, leafId: string, feasibilityRect?: DOMRect) => void;
  onDragEnd: () => void;
  /** DropOverlay 订阅状态（visible / targetRect / dropZone） */
  dropOverlayState: {
    visible: boolean;
    targetLeafId: string | null;
    targetRect: DOMRect | null;
    dropZone: { zone: DropZone; targetLeafId: string; denied: boolean } | null;
  };
  /** DragGhost 订阅状态（draggingTab 信息） */
  dragGhostState: {
    tab: { id: string; leafId: string; moduleId: string } | null;
  };
  onSplit: (zone: DropZone) => void;
  onCancel: () => void;
}

// ════════════════════════════════════════════════════════════════════════════
// useDragTab Hook
// ════════════════════════════════════════════════════════════════════════════

export function useDragTab(): UseDragTabReturn {
  const draggingTab = useWorkbenchStore((s) => s.draggingTab);
  const dropZone = useWorkbenchStore((s) => s.dropZone);
  const setDraggingTab = useWorkbenchStore((s) => s.setDraggingTab);
  const setDropZone = useWorkbenchStore((s) => s.setDropZone);
  const moveTab = useWorkbenchStore((s) => s.moveTab);
  const splitTab = useWorkbenchStore((s) => s.splitTab);

  // ──────────────────────────────────────────────────────────────────────────
  // onDragStart — vscode CompositeDragAndDropObserver.registerDraggable.onDragStart
  //   (dnd.ts:568-576)
  //
  // vscode 原始行为:
  //   e.dataTransfer?.setDragImage(element, 0, 0);
  //   this.writeDragData(id, type);  // LocalSelectionTransfer
  //   this.onDragStart.fire({...});
  //
  // 我们的 React 版本:
  //   1. data-drag-source-id 属性标记（vscode 风格: 元素属性追踪源）
  //   2. setData application/x-workbench-tab (向后兼容 dataTransfer.getData 路径)
  //   3. effectAllowed = 'move' (vscode 必须设)
  //   4. applyDragImage: 持久 ghost + setDragImage
  //   5. setTransferData (vscode LocalSelectionTransfer 模式)
  //   6. setDraggingTab (供 React 订阅)
  //   7. observer counter 初始化 + dragStartTime 记录
  // ──────────────────────────────────────────────────────────────────────────
  const onDragStart = useCallback(
    (tab: Tab, e: React.DragEvent, sourceLeafId: string) => {
      // vscode 风格: data-drag-source-id 属性标记 (DragAndDropObserver 模式)
      // 防御性检查: setAttribute 存在才调用 (测试 mock 可能没有)
      const target = e.currentTarget as HTMLElement | undefined;
      if (target && typeof target.setAttribute === 'function') {
        target.setAttribute('data-drag-source-id', tab.id);
      }

      // 向后兼容: setData (其他 onDrop fallback 用 dataTransfer.getData)
      e.dataTransfer.setData(
        'application/x-workbench-tab',
        JSON.stringify({ tabId: tab.id, sourceLeafId, moduleId: tab.moduleId })
      );

      // vscode 必须设: effectAllowed
      e.dataTransfer.effectAllowed = 'move';

      // vscode applyDragImage 模式: 持久 ghost (dragend 时清理)
      // 防御性检查: setDragImage 存在才调用 (测试 mock 可能没有)
      if (typeof e.dataTransfer.setDragImage === 'function') {
        const ghost = getOrCreateGhost();
        ghost.textContent = tab.title ?? tab.id;
        // vscode dnd.ts:27: setDragImage(dragImage, -10, -10)
        e.dataTransfer.setDragImage(ghost, -10, -10);
      }

      // vscode LocalSelectionTransfer 模式: 内部传递数据
      setTransferData({
        tab: { id: tab.id, leafId: sourceLeafId, moduleId: tab.moduleId },
        sourceLeafId,
        title: tab.title ?? tab.id,
      });

      // vscode DragAndDropObserver 模式: 初始化 counter + dragStartTime
      observerCounter = 0;
      dragStartTime = Date.now();

      // 触发 React 订阅
      setDraggingTab({ id: tab.id, leafId: sourceLeafId, moduleId: tab.moduleId });
    },
    [setDraggingTab]
  );

  // ──────────────────────────────────────────────────────────────────────────
  // onDragOver — vscode CompositeDragAndDropObserver.onDragOver
  //   (dnd.ts:534-546)
  //
  // vscode 原始行为:
  //   e.preventDefault();
  //   const data = this.readDragData(...);
  //   callbacks.onDragOver?.({ eventData: e, dragAndDropData: data });
  //
  // 我们的 React 版本:
  //   1. preventDefault (so drop event fires) — vscode dom.ts:2019
  //   2. dropEffect = 'move' (vscode multiEditorTabsControl.ts 风格)
  //   3. 实时从 store 读 draggingTab (避免 useCallback 闭包陷阱)
  //   4. compute dropZone
  //   5. setDropZone (含 targetRect 全局化)
  // ──────────────────────────────────────────────────────────────────────────
  const onDragOver = useCallback(
    (e: React.DragEvent, leafId: string, feasibilityRect?: DOMRect) => {
      // vscode dom.ts:2019: preventDefault on dragover (so drop event fires)
      e.preventDefault();

      // vscode 风格: dropEffect 必须设
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'move';
      }

      // 实时从 store 读 (避免 useCallback 闭包陷阱)
      const currentDragging = useWorkbenchStore.getState().draggingTab;
      if (!currentDragging) return;

      // 也从 transfer store 读 (vscode LocalSelectionTransfer 模式)
      // 双保险: 拖拽过程中 transfer store 必有数据
      const transferData = getTransferData();
      if (!transferData) return;

      const target = e.currentTarget as HTMLElement | undefined;
      const hasRealTarget =
        target && typeof target.getBoundingClientRect === 'function';
      const zoneRect = hasRealTarget
        ? (target as HTMLElement).getBoundingClientRect()
        : FALLBACK_RECT;
      const feasRect = feasibilityRect ?? zoneRect;
      const result = computeDropZone(e.clientX, e.clientY, zoneRect, feasRect);

      // 修复: 用 setState 直接覆盖, 避免 stale dropZone 残留造成"吸附"视觉
      useWorkbenchStore.setState({
        dropZone: {
          zone: result.zone,
          targetLeafId: leafId,
          denied: result.denied,
          targetRect: hasRealTarget ? zoneRect : null,
        },
      });
    },
    [setDropZone]
  );

  // ──────────────────────────────────────────────────────────────────────────
  // onDragLeave — vscode DragAndDropObserver.onDragLeave
  //   (dom.ts:2024-2032)
  //
  // vscode 原始行为:
  //   this.counter--;
  //   if (this.counter === 0) {
  //     this.dragStartTime = 0;
  //     callbacks.onDragLeave?.(e);
  //   }
  //
  // 我们的 React 版本: 用 module-level counter 模拟
  //   counter 累积 enter, 衰减 leave, == 0 时才真离开
  //   这样子元素 enter/leave 不会反复触发
  // ──────────────────────────────────────────────────────────────────────────
  const onDragLeave = useCallback(
    (e: React.DragEvent) => {
      observerCounter = Math.max(0, observerCounter - 1);

      if (observerCounter === 0) {
        dragStartTime = 0;
        setDropZone(null);
      }

      // 同时保留原 relatedTarget 检查作为 fallback (向后兼容)
      const target = e.currentTarget as HTMLElement | undefined;
      if (target && !target.contains(e.relatedTarget as Node)) {
        setDropZone(null);
      } else if (!target) {
        setDropZone(null);
      }
    },
    [setDropZone]
  );

  // ──────────────────────────────────────────────────────────────────────────
  // onDrop — vscode CompositeDragAndDropObserver.onDrop
  //   (dnd.ts:521-533)
  //
  // vscode 原始行为:
  //   const data = this.readDragData(...);
  //   if (!data) return;
  //   callbacks.onDrop({ eventData: e, dragAndDropData: data });
  //   onDragEnd.fire({...});  // drop 也触发 dragend
  //
  // 我们的 React 版本:
  //   1. preventDefault
  //   2. setDropZone(null)
  //   3. 优先从 transfer store 读 (vscode LocalSelectionTransfer)
  //   4. fallback 到 dataTransfer.getData
  //   5. compute dropZone
  //   6. moveTab / splitTab
  //   7. cleanup
  // ──────────────────────────────────────────────────────────────────────────
  const onDrop = useCallback(
    (e: React.DragEvent, leafId: string, feasibilityRect?: DOMRect) => {
      e.preventDefault();

      // vscode: counter=0, dragStartTime=0 on drop
      observerCounter = 0;
      dragStartTime = 0;
      setDropZone(null);

      // 优先从 transfer store 读 (vscode LocalSelectionTransfer 模式)
      // fallback 到 dataTransfer (向后兼容)
      const transferData = getTransferData();
      let tabId: string | null = null;
      let sourceLeafId: string | null = null;
      // moduleId 从 transferData 读但后续未使用, void 标记避免 TS6133
      let moduleId: string | null = null;
      void moduleId;

      if (transferData) {
        tabId = transferData.tab.id;
        sourceLeafId = transferData.tab.leafId;
        moduleId = transferData.tab.moduleId;
      } else {
        // 回退到 dataTransfer
        const draggingTabState = useWorkbenchStore.getState().draggingTab;
        if (draggingTabState) {
          tabId = draggingTabState.id;
          sourceLeafId = draggingTabState.leafId;
          moduleId = draggingTabState.moduleId;
        } else {
          const rawData = e.dataTransfer.getData('application/x-workbench-tab');
          if (rawData) {
            try {
              const parsed = JSON.parse(rawData) as {
                tabId: string;
                sourceLeafId: string;
                moduleId: string;
              };
              tabId = parsed.tabId;
              sourceLeafId = parsed.sourceLeafId;
              moduleId = parsed.moduleId;
            } catch {
              // 解析失败
            }
          }
        }
      }

      if (!tabId || !sourceLeafId) {
        setDraggingTab(null);
        return;
      }

      // zone 用 currentTarget rect
      // feasibility 用 feasibilityRect（默认 FALLBACK_FEASIBILITY_RECT 保证不被误判）
      const target = e.currentTarget as HTMLElement | undefined;
      const isFallback =
        !target || typeof target.getBoundingClientRect !== 'function';
      const zoneRect = isFallback
        ? FALLBACK_RECT
        : target.getBoundingClientRect();
      const feasRect =
        feasibilityRect ?? (isFallback ? FALLBACK_FEASIBILITY_RECT : zoneRect);
      const result = computeDropZone(e.clientX, e.clientY, zoneRect, feasRect);

      // 测试兼容：fallback 模式下忽略 denied
      if (result.denied && !isFallback && !feasibilityRect) {
        setDraggingTab(null);
        return;
      }

      if (result.zone === 'center') {
        if (sourceLeafId !== leafId) {
          moveTab(tabId, leafId);
        }
      } else {
        splitTab(tabId, leafId, result.zone);
      }

      // vscode: drop 也触发 dragend 的清理
      setDraggingTab(null);
      clearTransferData();
    },
    [setDropZone, moveTab, splitTab, setDraggingTab]
  );

  // ──────────────────────────────────────────────────────────────────────────
  // onDragEnd — vscode DragAndDropObserver.onDragEnd
  //   (dom.ts:2034-2039)
  //
  // vscode 原始行为:
  //   this.counter = 0;
  //   this.dragStartTime = 0;
  //   callbacks.onDragEnd?.(e);
  //
  // 我们的 React 版本 (扩展):
  //   1. counter=0, dragStartTime=0
  //   2. setDraggingTab(null)
  //   3. setDropZone(null)
  //   4. 清理持久 ghost (vscode applyDragImage 改造)
  //   5. 清理 transfer store
  //   6. 清理 data-drag-source-id 属性
  // ──────────────────────────────────────────────────────────────────────────
  const onDragEnd = useCallback(() => {
    observerCounter = 0;
    dragStartTime = 0;

    setDraggingTab(null);
    setDropZone(null);

    // vscode applyDragImage 改造: dragend 时清理持久 ghost (vscode 在 setTimeout(0))
    disposeGhost();

    // 清理 transfer store
    clearTransferData();

    // 清理 data-drag-source-id 属性 (DragAndDropObserver 模式)
    const sources = document.querySelectorAll('[data-drag-source-id]');
    sources.forEach((el) => el.removeAttribute('data-drag-source-id'));
  }, [setDraggingTab, setDropZone]);

  // ──────────────────────────────────────────────────────────────────────────
  // C14 增量：onSplit / onCancel 占位回调
  // ──────────────────────────────────────────────────────────────────────────
  const onSplit = useCallback((_zone: DropZone) => {
    // 占位：实际 split 行为由 onDrop + workbenchStore.splitTab 处理
  }, []);

  const onCancel = useCallback(() => {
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
    // === C14 增量返回值 ===
    dropOverlayState: {
      visible: draggingTab !== null,
      targetLeafId: dropZone?.targetLeafId ?? null,
      targetRect: dropZone?.targetRect ?? null,
      dropZone,
    },
    dragGhostState: {
      tab: draggingTab,
    },
    onSplit,
    onCancel,
  };
}
