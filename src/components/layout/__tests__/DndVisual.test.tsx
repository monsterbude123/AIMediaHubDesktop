// src/components/layout/__tests__/DndVisual.test.tsx
// Phase 4-5: DnD 视觉组件测试 — DragGhost / DropOverlay / SplitPreview
// 取消 skip 的 4 个 DnD 测试

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DropOverlay } from '../DropOverlay';
import { DragGhost } from '../DragGhost';
import { SplitPreview, computePreviewColor, computePreviewBorderStyle } from '../SplitPreview';
import type { Tab, DropZone } from '@shared/types/workbench';

const mockTab: Tab = {
  id: 'tab-1',
  moduleId: 'assets',
  title: '资产管理',
  icon: 'Package',
};

describe('DnD Visual — DragGhost (Phase 5)', () => {
  it('DragGhost 渲染', () => {
    render(<DragGhost tab={mockTab} />);
    const ghost = screen.getByTestId('drag-ghost');
    expect(ghost).toBeInTheDocument();
    expect(ghost).toHaveAttribute('data-tab-id', 'tab-1');
    expect(ghost.textContent).toContain('资产管理');
  });

  it('DragGhost 渲染无 icon 的 tab', () => {
    const tabNoIcon: Tab = { ...mockTab, icon: '' };
    render(<DragGhost tab={tabNoIcon} />);
    expect(screen.getByTestId('drag-ghost')).toBeInTheDocument();
  });
});

describe('DnD Visual — DropOverlay (Phase 5)', () => {
  it('visible=false 时不渲染 DropOverlay', () => {
    const { container } = render(
      <DropOverlay
        visible={false}
        targetLeafId={null}
        dropZone={null}
        targetRect={null}
        draggingTab={null}
      />,
    );
    expect(screen.queryByTestId('drop-overlay')).not.toBeInTheDocument();
  });

  it('draggingTab=null 时不渲染 DropOverlay（即使 visible=true）', () => {
    const { container } = render(
      <DropOverlay
        visible={true}
        targetLeafId="leaf-1"
        dropZone={null}
        targetRect={null}
        draggingTab={null}
      />,
    );
    expect(screen.queryByTestId('drop-overlay')).not.toBeInTheDocument();
  });

  it('visible=true 且 draggingTab 非空时渲染 DropOverlay', () => {
    render(
      <DropOverlay
        visible={true}
        targetLeafId="leaf-1"
        dropZone={null}
        targetRect={null}
        draggingTab={mockTab}
      />,
    );
    expect(screen.getByTestId('drop-overlay')).toBeInTheDocument();
  });

  it('DropOverlay 渲染 DragGhost', () => {
    render(
      <DropOverlay
        visible={true}
        targetLeafId="leaf-1"
        dropZone={null}
        targetRect={null}
        draggingTab={mockTab}
      />,
    );
    expect(screen.getByTestId('drag-ghost')).toBeInTheDocument();
  });
});

describe('DnD Visual — SplitPreview (Phase 5)', () => {
  function makeRect(): DOMRect {
    return {
      x: 0, y: 0,
      left: 0, top: 0,
      right: 400, bottom: 300,
      width: 400, height: 300,
      toJSON: () => ({}),
    };
  }

  it('边缘 zone 颜色为 blue', () => {
    const rect = makeRect();
    render(<SplitPreview targetRect={rect} zone="left" />);
    const el = screen.getByTestId('split-preview-left');
    expect(el.className).toContain('border-blue-500');
  });

  it('中心 zone 颜色为 green', () => {
    const rect = makeRect();
    render(<SplitPreview targetRect={rect} zone="center" />);
    const el = screen.getByTestId('split-preview-center');
    expect(el.className).toContain('border-green-500');
  });

  it('denied zone 颜色为 gray', () => {
    const rect = makeRect();
    render(<SplitPreview targetRect={rect} zone="left" denied={true} />);
    const el = screen.getByTestId('split-preview-left');
    expect(el.className).toContain('border-gray-400');
  });

  it('computePreviewColor 正确映射', () => {
    expect(computePreviewColor('center')).toBe('green');
    expect(computePreviewColor('left')).toBe('blue');
    expect(computePreviewColor('right')).toBe('blue');
    expect(computePreviewColor('up')).toBe('blue');
    expect(computePreviewColor('down')).toBe('blue');
    expect(computePreviewColor('center', true)).toBe('gray');
    expect(computePreviewColor('left', true)).toBe('gray');
  });

  it('denied 时 border-style 为 dashed', () => {
    expect(computePreviewBorderStyle(true)).toBe('dashed');
    expect(computePreviewBorderStyle(false)).toBe('solid');
  });

  it('targetRect 为 null 时不渲染', () => {
    render(<SplitPreview targetRect={null} zone="left" />);
    expect(screen.queryByTestId('split-preview-left')).not.toBeInTheDocument();
  });

  it('zone 为 null 时不渲染', () => {
    render(<SplitPreview targetRect={makeRect()} zone={null as unknown as DropZone} />);
    expect(screen.queryByTestId(/split-preview/)).not.toBeInTheDocument();
  });
});
