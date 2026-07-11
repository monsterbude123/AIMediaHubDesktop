// src/shared/hooks/useTauriDrag.ts
// Tauri 桌面端 + Web 通用拖拽模拟 — PointerEvents 替代 HTML5 native drag
// 解决 Tauri WebView2 禁用 HTML5 native drag 的问题（显示红色禁止符号）
// Web 端也使用本 hook 保持行为一致（统一代码路径）
//
// 设计要点：
//   1. mousedown 启动：记录起点 + 监听 window mousemove/mouseup
//   2. 阈值 5px：避免点击误触拖拽
//   3. document.elementFromPoint 找鼠标下的 leaf 容器（data-leaf-id）
//   4. computeDropZone 复用与 useDragTab 同一份算法
//   5. onMouseUp 触发 moveTab / splitTab（与 useDragTab.onDrop 行为一致）
//   6. DragGhost 跟手：本 hook 不直接渲染 ghost；调用方通过 store.draggingTab + DragGhost 自行渲染
//      （与 useDragTab 一致：ghost 跟手由 portal 内 mousemove 监听处理 — DropOverlay 已挂全局 mousemove）
//
// IS_TAURI 检测历史与背景 (C15-extra-fix + C16-fix):
//   - C15 旧实现: `window.__TAURI_INTERNALS__`（Tauri v2 内部 IPC 桥 global）
//   - C15 问题: `__TAURI_INTERNALS__` 是下划线前缀的内部 API，在 tauri build 生产构建的 WebView 中
//     可能被剥离/重命名，导致 IS_TAURI = false，WorkbenchTabBar 的 useTauriDrag 路径不触发，
//     走 HTML5 native drag（draggable=true），Tauri WebView2 禁用此 API（显示红色禁止符号），
//     拖拽完全失效。
//   - C15 修复: 公开 API `isTauri()` 为主，叠加 3 层兜底防御（`__TAURI_INTERNALS__` / `__TAURI__` / UA 嗅探）
//     `isTauri()` 内部实现 = `!!(globalThis || window).isTauri`（@tauri-apps/api/core.js line 280），
//     依赖 `app.withGlobalTauri: true` 时 Tauri 运行时注入的 `globalThis.isTauri = true`。
//     当前 tauri.conf.json line 13 `withGlobalTauri: true` → 公开 API 稳定可用。
//   - C16 用户反馈: "web端已经正常，构建之后的桌面端不正常，拖拽不动"
//     根因: 生产构建 (tauri build) 的 WebView 中以下 4 层防御全部失败:
//       1. `isTauri()` → false（globalThis.isTauri 未注入，withGlobalTauri 实际行为依赖 Tauri 版本）
//       2. `__TAURI_INTERNALS__` → 生产构建被剥离/重命名
//       3. `__TAURI__` → Tauri v1 才有
//       4. `/Tauri/i` UA → Tauri v2 WebView2 默认 UA 不含 "Tauri"（实际是 `Mozilla/5.0 ... Chrome/...`）
//   - C16 修复 (双保险):
//       A) 构建时常量 (本文件第 1 层): `__IS_TAURI_BUILD__` 由 vite.config.ts define 在
//          tauri build/dev 时注入为 true，在普通 web build 时注入为 false。Vite 在打包阶段
//          将其内联为字面量 `true` / `false`，不依赖任何运行时 global，100% 可靠。
//       B) 运行时探测 (main.tsx): 在 React 渲染前检测 `__TAURI_INTERNALS__.invoke` /
//          `__TAURI_IPC__` / `__TAURI__` 任一存在 → 同步设置 globalThis.isTauri = true，
//          让 @tauri-apps/api/core 的 isTauri() 在下游能正确返回 true。
//     这两层互补：构建常量作为主路径（生产 100% 准确），运行时探测作为开发模式 + 边缘场景兜底。

import { useCallback, useRef } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import type { Tab } from '@shared/types/workbench';
import { computeDropZone } from '@shared/utils/dropZone';

/**
 * 多重防御的 Tauri 运行时检测（同步布尔 — 调用方依赖同步判断）
 * 1. `__IS_TAURI_BUILD__` 构建时常量（vite.config.ts define 注入）— 生产 100% 准确
 * 2. `isTauri()` 公开 API（@tauri-apps/api/core）：依赖 `globalThis.isTauri` 注入
 * 3. `window.__TAURI_INTERNALS__` 内部 global（Tauri v2 dev 模式仍可工作）
 * 4. `window.__TAURI__` 内部 global（Tauri v1 兼容 + v2 withGlobalTauri 也注入）
 * 5. User-Agent 嗅探（Tauri WebView2 默认 UA 包含 "Tauri" 字样）
 */
export const IS_TAURI: boolean = (() => {
  if (typeof window === 'undefined') {
    // SSR/Node 环境：仅依赖构建时常量
    const v = typeof __IS_TAURI_BUILD__ !== 'undefined' && __IS_TAURI_BUILD__;
    console.log('[DBG-IS_TAURI] SSR/Node branch', { v });
    return v;
  }
  // #region debug-point B:IS_TAURI-eval
  const buildConst = typeof __IS_TAURI_BUILD__ !== 'undefined' && __IS_TAURI_BUILD__;
  // 第 1 层 (C16-fix): 构建时常量 — 由 vite.config.ts 在 tauri build/dev 时注入
  // 在 jsdom / vitest 等非 Tauri 构建环境下，__IS_TAURI_BUILD__ 为 false
  if (buildConst) {
    console.log('[DBG-IS_TAURI] L1 buildConst hit');
    return true;
  }
  // 第 2 层: 公开 API（生产构建首选）
  let l2 = false;
  try {
    l2 = isTauri();
  } catch (e) {
    // isTauri() 在 jsdom/SSR 等异常环境可能抛错, 静默 fallback
    console.log('[DBG-IS_TAURI] L2 isTauri threw', e);
  }
  if (l2) {
    console.log('[DBG-IS_TAURI] L2 isTauri() hit');
    return true;
  }
  // 第 3 层: 内部 global 兜底
  const w = window as unknown as {
    __TAURI_INTERNALS__?: unknown;
    __TAURI__?: unknown;
  };
  if (w.__TAURI_INTERNALS__ !== undefined) {
    console.log('[DBG-IS_TAURI] L3 __TAURI_INTERNALS__ hit');
    return true;
  }
  if (w.__TAURI__ !== undefined) {
    console.log('[DBG-IS_TAURI] L3 __TAURI__ hit');
    return true;
  }
  // 第 4 层: User-Agent 嗅探兜底
  if (typeof navigator !== 'undefined' && /Tauri/i.test(navigator.userAgent)) {
    console.log('[DBG-IS_TAURI] L4 UA hit');
    return true;
  }
  console.log('[DBG-IS_TAURI] all layers miss → false');
  return false;
  // #endregion
})();

const DRAG_THRESHOLD = 5;

interface UseTauriDragReturn {
  /** 鼠标按下事件处理 — 替代 onDragStart（HTML5 native） */
  onMouseDown: (
    e: React.MouseEvent,
    tab: Tab,
    sourceLeafId: string
  ) => void;
  /** 当前是否正在拖拽（与 store.draggingTab 同步） */
  isDragging: boolean;
}

/**
 * useTauriDrag — 统一拖拽 hook（PointerEvent 模拟）
 *
 * 行为与 useDragTab 完全一致：
 *   - onMouseDown 替代 onDragStart
 *   - 内部 mousemove 替代 onDragOver
 *   - 内部 mouseup 替代 onDrop / onDragEnd
 *
 * 调用方契约：
 *   - Tab 元素上挂 onMouseDown={(e) => onMouseDown(e, tab, tab.leafId)}
 *   - Tab 元素上不要挂 draggable（会与 mousedown 冲突）
 *   - Leaf 容器上挂 data-leaf-id={leaf.id}（用于 elementFromPoint 找 target）
 */
export function useTauriDrag(): UseTauriDragReturn {
  const draggingTab = useWorkbenchStore((s) => s.draggingTab);
  const setDraggingTab = useWorkbenchStore((s) => s.setDraggingTab);
  const setDropZone = useWorkbenchStore((s) => s.setDropZone);
  const moveTab = useWorkbenchStore((s) => s.moveTab);
  const splitTab = useWorkbenchStore((s) => s.splitTab);

  // isDragging 用 module-level ref（避免 useCallback 闭包陷阱 — 与 useDragTab 行为对齐）
  const stateRef = useRef<{
    isDragging: boolean;
    startX: number;
    startY: number;
  }>({ isDragging: false, startX: 0, startY: 0 });

  const onMouseDown = useCallback(
    (e: React.MouseEvent, tab: Tab, sourceLeafId: string) => {
      if (e.button !== 0) return; // 只响应左键
      e.preventDefault();

      // 防御性 fallback: 调用方传入的 sourceLeafId 可能为空（典型场景：workbenchStore.openModule
      // 创建的新 tab 自身没有 leafId 字段，调用方依赖 useMemo 注入 leafId 时偶发漏传）
      // 实时从 store 取 activeLeafId 作为兜底，保证 dropZone 写入路径始终能匹配 source leaf
      const effectiveSourceLeafId =
        sourceLeafId || useWorkbenchStore.getState().activeLeafId || '';
      if (!effectiveSourceLeafId) return;

      const startX = e.clientX;
      const startY = e.clientY;
      stateRef.current = { isDragging: false, startX, startY };

      const onMouseMove = (ev: MouseEvent) => {
        const dx = Math.abs(ev.clientX - startX);
        const dy = Math.abs(ev.clientY - startY);

        if (
          !stateRef.current.isDragging &&
          (dx > DRAG_THRESHOLD || dy > DRAG_THRESHOLD)
        ) {
          // 越过阈值 → 真正开始拖拽
          stateRef.current.isDragging = true;
          setDraggingTab({
            id: tab.id,
            leafId: effectiveSourceLeafId,
            moduleId: tab.moduleId,
          });
          document.body.style.cursor = 'grabbing';
        }

        if (stateRef.current.isDragging) {
          // 找到鼠标下的 leaf 容器
          const el = document.elementFromPoint(ev.clientX, ev.clientY);
          if (!el) {
            setDropZone(null);
            return;
          }
          const leafEl = el.closest('[data-leaf-id]') as HTMLElement | null;
          if (!leafEl) {
            setDropZone(null);
            return;
          }
          const leafId = leafEl.getAttribute('data-leaf-id');
          if (!leafId) {
            setDropZone(null);
            return;
          }
          if (leafId === effectiveSourceLeafId) {
            // 拖到源 Leaf 自身 → 清空 dropZone（不预览）
            setDropZone(null);
            return;
          }

          const rect = leafEl.getBoundingClientRect();
          // zoneRect 与 feasibilityRect 同用 leaf 自身（leaf 是分屏边界，尺寸足够大）
          const result = computeDropZone(ev.clientX, ev.clientY, rect, rect);

          useWorkbenchStore.setState({
            dropZone: {
              zone: result.zone,
              targetLeafId: leafId,
              denied: result.denied,
              targetRect: rect,
            },
          });
        }
      };

      const onMouseUp = (ev: MouseEvent) => {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        document.body.style.cursor = '';

        if (!stateRef.current.isDragging) {
          stateRef.current.isDragging = false;
          return;
        }

        // 找 drop target
        const el = document.elementFromPoint(ev.clientX, ev.clientY);
        if (el) {
          const leafEl = el.closest('[data-leaf-id]') as HTMLElement | null;
          if (leafEl) {
            const leafId = leafEl.getAttribute('data-leaf-id');
            if (leafId && leafId !== effectiveSourceLeafId) {
              const rect = leafEl.getBoundingClientRect();
              const result = computeDropZone(
                ev.clientX,
                ev.clientY,
                rect,
                rect
              );
              if (result.zone === 'center') {
                if (!result.denied) {
                  moveTab(tab.id, leafId);
                }
              } else if (!result.denied) {
                splitTab(tab.id, leafId, result.zone);
              }
            }
          }
        }

        setDraggingTab(null);
        setDropZone(null);
        stateRef.current.isDragging = false;
      };

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    },
    [setDraggingTab, setDropZone, moveTab, splitTab]
  );

  return { onMouseDown, isDragging: !!draggingTab };
}
