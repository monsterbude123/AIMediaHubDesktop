// src/components/layout/DropOverlay.tsx
// 全屏透明覆盖层 — 拖拽期间挂载到 document.body，承载 SplitPreview + DragGhost
// 与 contracts/domain-models.md §C14.1 + design.md §C14.1 对齐
// 对应 tasks.md T31
//
// 设计决策（design.md §C14.0）：
//   - 选择方案 A：Portal-based（vscode 对齐 + 跨 Leaf 稳定 + 嵌套分屏支持）
//   - pointer-events-none：避免遮挡底层 mouseover 事件
//   - z-50：高于 Workbench 默认层级

import { createPortal } from 'react-dom';
import type { CSSProperties } from 'react';
import { useEffect } from 'react';
import type { DropZone, Tab } from '@shared/types/workbench';
import type { DropZoneResult } from '@shared/utils/dropZone';
import { SplitPreview } from './SplitPreview';
import { DragGhost } from './DragGhost';

export interface DropOverlayProps {
  /** 挂载状态（与 workbenchStore.draggingTab 严格同步 — INV-DND-VSC-01） */
  visible: boolean;
  /** 目标 Leaf ID（用于 SplitPreview 定位） */
  targetLeafId: string | null;
  /** 当前 split zone（来自 useDragTab dropZone） */
  dropZone: DropZoneResult | null;
  /** 目标 Leaf 的 bounding rect（用于 SplitPreview 几何计算） */
  targetRect: DOMRect | null;
  /** 正在拖拽的 Tab（null 时 DropOverlay 卸载） */
  draggingTab: Tab | null;
  /** onSplit 回调（DropZone 落点确认） */
  onSplit?: (zone: DropZone) => void;
  /** onCancel 回调（ESC 取消拖拽） */
  onCancel?: () => void;
}

/**
 * DropOverlay — 全屏透明覆盖层
 * - visible=false 或 draggingTab=null → 返回 null（卸载 portal）
 * - visible=true → createPortal 挂载到 document.body
 * - 内部承载 SplitPreview（高亮矩形）+ DragGhost（拖拽幽灵）
 */
export function DropOverlay({
  visible,
  targetLeafId,
  dropZone,
  targetRect,
  draggingTab,
  onSplit,
  onCancel,
}: DropOverlayProps) {
  // INV-DND-VSC-01: visible 与 draggingTab 严格同步
  // INV-DND-VSC-02: dropend 后 DropOverlay 必须卸载
  useEffect(() => {
    if (visible) {
      try {
        window.dispatchEvent(new CustomEvent('dnd:overlay:mount'));
      } catch {
        // 静默
      }
    } else {
      try {
        window.dispatchEvent(new CustomEvent('dnd:overlay:unmount'));
      } catch {
        // 静默
      }
    }
    return () => {
      if (visible) {
        try {
          window.dispatchEvent(new CustomEvent('dnd:overlay:unmount'));
        } catch {
          // 静默
        }
      }
    };
  }, [visible]);

  // ESC 键 → onCancel 取消拖拽（C14 增强：键盘可访问性）
  useEffect(() => {
    if (!visible) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onCancel) {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [visible, onCancel]);

  // onSplit 引用占位（C14 阶段由 WorkbenchArea 接管 drop 处理，DropOverlay 暴露 API 备用）
  // 这里使用 noop 引用避免 TS6133 警告；C15+ 会在 drop 事件路径中调用
  useEffect(() => {
    void onSplit;
  }, [onSplit]);

  // visible=false 或 draggingTab=null → 不渲染
  if (!visible || !draggingTab) return null;

  const containerStyle: CSSProperties = {
    position: 'fixed',
    inset: 0,
    zIndex: 50,
    pointerEvents: 'none',
  };

  return createPortal(
    <div
      data-component="drop-overlay"
      data-testid="drop-overlay"
      style={containerStyle}
      role="presentation"
      data-target-leaf-id={targetLeafId ?? ''}
      data-zone={dropZone?.zone ?? ''}
      data-denied={dropZone?.denied ? 'true' : 'false'}
    >
      {/* 实时预览矩形（INV-DND-VSC-03: 边缘=blue, 中心=green, denied=gray dashed）
          Bug 1 修复 (2026-07-08): 中心区（zone='center' && !denied）= 合并，无 preview 意义
            - 拖到主区域中心时不再显示整片 blue 矩形
            - DragGhost 永远显示（跟手），提供拖拽反馈
            - DropZoneOverlay（在 TabPane 内）继续负责中心区的"合并"标签 */}
      {dropZone && targetRect && (dropZone.zone !== 'center' || dropZone.denied) && (
        <SplitPreview
          targetRect={targetRect}
          zone={dropZone.zone}
          denied={dropZone.denied}
        />
      )}

      {/* 自定义拖拽幽灵（不依赖 setDragImage 静态限制） */}
      <DragGhost tab={draggingTab} />
    </div>,
    document.body,
  );
}

// Re-export onSplit/onCancel 类型供外部使用
export type { DropZone, DropZoneResult, Tab };
