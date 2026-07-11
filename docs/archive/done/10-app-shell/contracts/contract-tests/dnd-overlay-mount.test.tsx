/**
 * V-DND-OVERLAY-MOUNT-01 — DropOverlay 挂载/卸载契约
 *
 * 对应 domain-models.md §C14.1 / events.md §C14.1 §C14.2
 * 验证位置：6 个用例
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { DropOverlay } from '@/components/layout/DropOverlay';
import { useWorkbenchStore } from '@/shared/stores/workbenchStore';
import type { Tab } from '@/shared/types/workbench';

const makeTab = (): Tab => ({
  id: 'tab-test-001',
  moduleId: 'assets',
  title: '资产管理',
  icon: 'FolderOpen',
});

const makeRect = (): DOMRect => ({
  x: 0, y: 0, width: 800, height: 600,
  left: 0, top: 0, right: 800, bottom: 600,
  toJSON: () => ({}),
});

describe('DropOverlay Mount Contract (V-DND-OVERLAY-MOUNT-01)', () => {
  beforeEach(() => {
    cleanup();
    useWorkbenchStore.setState({ draggingTab: null, dropZone: null });
    document.body.innerHTML = '';
  });

  afterEach(() => {
    cleanup();
    useWorkbenchStore.setState({ draggingTab: null, dropZone: null });
  });

  describe('mount/unmount lifecycle', () => {
    it('should NOT render DropOverlay when draggingTab is null', () => {
      const { container } = render(
        <DropOverlay
          visible={false}
          targetLeafId={null}
          dropZone={null}
          targetRect={null}
          draggingTab={null}
        />,
      );
      // container 内不应有 drop-overlay
      expect(container.querySelector('[data-testid="drop-overlay"]')).toBeNull();
    });

    it('should render DropOverlay when draggingTab is set (visible=true)', () => {
      const tab = makeTab();
      const { container } = render(
        <DropOverlay
          visible={true}
          targetLeafId="L1"
          dropZone={{ zone: 'center', targetLeafId: 'L1', denied: false }}
          targetRect={makeRect()}
          draggingTab={tab}
        />,
      );
      // portal 节点应在 document.body 末尾
      const overlay = document.querySelector('[data-testid="drop-overlay"]');
      expect(overlay).not.toBeNull();
      expect(overlay?.parentElement).toBe(document.body);
      // 容器内不渲染（portal 走 document.body）
      expect(container.querySelector('[data-testid="drop-overlay"]')).toBeNull();
    });

    it('should unmount DropOverlay on dragend (draggingTab=null)', () => {
      const tab = makeTab();
      const { rerender } = render(
        <DropOverlay
          visible={true}
          targetLeafId="L1"
          dropZone={{ zone: 'center', targetLeafId: 'L1', denied: false }}
          targetRect={makeRect()}
          draggingTab={tab}
        />,
      );
      expect(document.querySelector('[data-testid="drop-overlay"]')).not.toBeNull();

      // 模拟 dragend: visible=false
      rerender(
        <DropOverlay
          visible={false}
          targetLeafId={null}
          dropZone={null}
          targetRect={null}
          draggingTab={null}
        />,
      );
      expect(document.querySelector('[data-testid="drop-overlay"]')).toBeNull();
    });
  });

  describe('state synchronization (INV-DND-VSC-01)', () => {
    it('should keep visible in sync with draggingTab state', () => {
      const tab = makeTab();
      const { rerender } = render(
        <DropOverlay
          visible={true}
          targetLeafId="L1"
          dropZone={{ zone: 'left', targetLeafId: 'L1', denied: false }}
          targetRect={makeRect()}
          draggingTab={tab}
        />,
      );
      // visible=true + draggingTab=non-null → mount
      expect(document.querySelector('[data-testid="drop-overlay"]')).not.toBeNull();

      // 模拟同步：draggingTab=null → unmount
      rerender(
        <DropOverlay
          visible={true}
          targetLeafId={null}
          dropZone={null}
          targetRect={null}
          draggingTab={null}
        />,
      );
      expect(document.querySelector('[data-testid="drop-overlay"]')).toBeNull();
    });

    it('should dispatch "dnd:overlay:mount" event on mount', () => {
      const handler = vi.fn();
      window.addEventListener('dnd:overlay:mount', handler);

      const tab = makeTab();
      render(
        <DropOverlay
          visible={true}
          targetLeafId="L1"
          dropZone={{ zone: 'center', targetLeafId: 'L1', denied: false }}
          targetRect={makeRect()}
          draggingTab={tab}
        />,
      );
      expect(handler).toHaveBeenCalled();

      window.removeEventListener('dnd:overlay:mount', handler);
    });

    it('should dispatch "dnd:overlay:unmount" event on unmount', () => {
      const handler = vi.fn();
      window.addEventListener('dnd:overlay:unmount', handler);

      const tab = makeTab();
      const { unmount } = render(
        <DropOverlay
          visible={true}
          targetLeafId="L1"
          dropZone={{ zone: 'center', targetLeafId: 'L1', denied: false }}
          targetRect={makeRect()}
          draggingTab={tab}
        />,
      );
      unmount();
      expect(handler).toHaveBeenCalled();

      window.removeEventListener('dnd:overlay:unmount', handler);
    });
  });
});
