// src/components/diagnostic/__tests__/DiagnosticView.test.tsx
// Phase D 测试: DiagnosticView 响应式布局 — desktop/mobile/tablet 不同渲染状态
// 对应 tasks.md D4 + E2 (responsive tests: >= 2)

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { useDiagnosticStore, __resetDiagnosticStoreForTest } from '@shared/stores/diagnosticStore';
import DiagnosticView from '../DiagnosticView';

/** 辅助：设置 window 宽度 + layoutStore breakpoint */
function setBreakpoint(width: number, bp: 'desktop' | 'tablet' | 'mobile') {
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: width,
  });
  useLayoutStore.getState().setBreakpoint(bp);
}

function renderDiagnosticView(overrides: Record<string, unknown> = {}) {
  return render(
    <DiagnosticView
      sidebar={<div data-testid="sidebar-content">Sidebar</div>}
      center={<div data-testid="center-content">Center</div>}
      rightPanel={<div data-testid="rightpanel-content">RightPanel</div>}
      bottomPanel={<div data-testid="bottompanel-content">BottomPanel</div>}
      {...overrides}
    />,
  );
}

describe('DiagnosticView — 响应式布局', () => {
  beforeEach(() => {
    __resetDiagnosticStoreForTest();
  });

  afterEach(() => {
    __resetDiagnosticStoreForTest();
  });

  // ── D4.1: Desktop Wide (≥1280px) ──

  describe('Desktop Wide (≥1280px)', () => {
    beforeEach(() => {
      setBreakpoint(1440, 'desktop');
    });

    it('完整布局: Sidebar(宽) + Center + RightPanel + BottomPanel 全部渲染', () => {
      renderDiagnosticView({ rightPanelVisible: true });

      expect(screen.getByTestId('diagnostic-view')).toBeInTheDocument();
      expect(screen.getByTestId('diagnostic-sidebar')).toBeInTheDocument();
      expect(screen.getByTestId('diagnostic-center')).toBeInTheDocument();
      expect(screen.getByTestId('diagnostic-rightpanel')).toBeInTheDocument();
      expect(screen.getByTestId('diagnostic-bottompanel')).toBeInTheDocument();

      // Sidebar 在 desktop wide 应该是宽侧边栏
      const sidebar = screen.getByTestId('diagnostic-sidebar');
      expect(sidebar.className).toContain('w-56');
    });

    it('RightPanel 未选中 issue 时隐藏（宽度为 0）', () => {
      renderDiagnosticView({ rightPanelVisible: false });

      const rightPanel = screen.getByTestId('diagnostic-rightpanel');
      expect(rightPanel.className).toContain('w-0');
    });

    it('选中 issue 时 RightPanel 自动打开', () => {
      useDiagnosticStore.getState().selectIssue('test-issue-1');

      renderDiagnosticView({ rightPanelVisible: false });

      const rightPanel = screen.getByTestId('diagnostic-rightpanel');
      expect(rightPanel.className).toContain('w-96');
    });
  });

  // ── D4.2: Desktop Narrow (1024–1279px) ──

  describe('Desktop Narrow (1024–1279px)', () => {
    beforeEach(() => {
      setBreakpoint(1100, 'desktop');
    });

    it('Sidebar 正常宽度, RightPanel 滑出抽屉模式', () => {
      renderDiagnosticView({ rightPanelVisible: true });

      const sidebar = screen.getByTestId('diagnostic-sidebar');
      expect(sidebar.className).toContain('w-56');

      const rightPanel = screen.getByTestId('diagnostic-rightpanel');
      // Desktop Narrow: fixed + translate-x-0
      expect(rightPanel.className).toContain('fixed');
      expect(rightPanel.className).toContain('translate-x-0');
    });

    it('RightPanel 关闭时 translate-x-full 隐藏', () => {
      renderDiagnosticView({ rightPanelVisible: false });

      const rightPanel = screen.getByTestId('diagnostic-rightpanel');
      expect(rightPanel.className).toContain('translate-x-full');
    });

    it('RightPanel 打开时显示遮罩 overlay', () => {
      renderDiagnosticView({ rightPanelVisible: true });

      expect(screen.getByTestId('diagnostic-rightpanel-overlay')).toBeInTheDocument();
    });
  });

  // ── D4.3: Tablet (768–1023px) ──

  describe('Tablet (768–1023px)', () => {
    beforeEach(() => {
      setBreakpoint(900, 'tablet');
    });

    it('Sidebar 收缩为图标栏 (w-12)', () => {
      renderDiagnosticView();

      const sidebar = screen.getByTestId('diagnostic-sidebar');
      expect(sidebar.className).toContain('w-12');
    });

    it('RightPanel 全宽覆盖 + 遮罩', () => {
      renderDiagnosticView({ rightPanelVisible: true });

      const rightPanel = screen.getByTestId('diagnostic-rightpanel');
      expect(rightPanel.className).toContain('fixed');
      expect(rightPanel.className).toContain('w-full');
      expect(rightPanel.className).toContain('translate-x-0');
      expect(screen.getByTestId('diagnostic-rightpanel-overlay')).toBeInTheDocument();
    });
  });

  // ── D4.4: Mobile (<768px) ──

  describe('Mobile (<768px)', () => {
    beforeEach(() => {
      setBreakpoint(375, 'mobile');
    });

    it('Sidebar 隐藏', () => {
      renderDiagnosticView();

      const sidebar = screen.getByTestId('diagnostic-sidebar');
      expect(sidebar.className).toContain('w-0');
    });

    it('RightPanel 全屏覆盖', () => {
      renderDiagnosticView({ rightPanelVisible: true });

      const rightPanel = screen.getByTestId('diagnostic-rightpanel');
      expect(rightPanel.className).toContain('fixed');
      expect(rightPanel.className).toContain('inset-0');
      expect(rightPanel.className).toContain('translate-x-0');
    });

    it('BottomPanel 高度为 h-30', () => {
      renderDiagnosticView();

      const bottomPanel = screen.getByTestId('diagnostic-bottompanel');
      expect(bottomPanel.className).toContain('h-30');
    });
  });

  // ── D4.5: 断点切换不丢失选中状态 ──

  it('断点切换后 selectedIssueId 保持不变', () => {
    setBreakpoint(1440, 'desktop');
    useDiagnosticStore.getState().selectIssue('persistent-issue-1');

    const { rerender } = render(
      <DiagnosticView
        sidebar={<div>Sidebar</div>}
        center={<div>Center</div>}
        rightPanel={<div>RightPanel</div>}
        bottomPanel={<div>BottomPanel</div>}
      />,
    );

    // 确认选中
    expect(useDiagnosticStore.getState().selectedIssueId).toBe('persistent-issue-1');

    // 切换到 mobile
    setBreakpoint(375, 'mobile');
    rerender(
      <DiagnosticView
        sidebar={<div>Sidebar</div>}
        center={<div>Center</div>}
        rightPanel={<div>RightPanel</div>}
        bottomPanel={<div>BottomPanel</div>}
      />,
    );

    // 选中状态应该保持
    expect(useDiagnosticStore.getState().selectedIssueId).toBe('persistent-issue-1');
  });
});
