// src/components/diagnostic/DiagnosticView.tsx
// Phase D: 诊断视图响应式容器 — 4 断点布局自适应
// tasks.md D4: Desktop Wide/Narrow + Tablet/Mobile 样式切换
// 断点切换不丢失选中状态（Zustand persist + useDiagnosticStore）

import { type ReactNode } from 'react';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { useDiagnosticStore } from '@shared/stores/diagnosticStore';
import { cn } from '@/lib/utils';

// ── 4 断点分辨率 ──

export type DiagBreakpoint = 'dw' | 'dn' | 'tb' | 'mb';

/** 根据 window.innerWidth 判定诊断 4 断点 */
export function getDiagnosticBreakpoint(): DiagBreakpoint {
  const w = window.innerWidth;
  if (w < 768) return 'mb';
  if (w < 1024) return 'tb';
  if (w < 1280) return 'dn';
  return 'dw';
}

/** 诊断断点名 */
export const DIAG_BREAKPOINT_LABELS: Record<DiagBreakpoint, string> = {
  dw: 'Desktop Wide',
  dn: 'Desktop Narrow',
  tb: 'Tablet',
  mb: 'Mobile',
};

// ── Props ──

export interface DiagnosticViewProps {
  /** 侧边栏内容（健康列表） */
  sidebar?: ReactNode;
  /** 中心内容区（HealthGrid + RealTimeMetrics + 工具） */
  center?: ReactNode;
  /** RightPanel 内容（问题详情） */
  rightPanel?: ReactNode;
  /** BottomPanel 内容（日志/问题/事件 Tab） */
  bottomPanel?: ReactNode;
  /** RightPanel 是否可见 */
  rightPanelVisible?: boolean;
  /** RightPanel 关闭回调 */
  onRightPanelClose?: () => void;
  /** 附加类名 */
  className?: string;
}

// ── 组件 ──

export default function DiagnosticView({
  sidebar,
  center,
  rightPanel,
  bottomPanel,
  rightPanelVisible = false,
  onRightPanelClose,
  className,
}: DiagnosticViewProps) {
  const breakpoint = useLayoutStore((s) => s.breakpoint);
  const selectedIssueId = useDiagnosticStore((s) => s.selectedIssueId);

  const isDesktopWide = breakpoint === 'desktop' && window.innerWidth >= 1280;
  const isDesktopNarrow = breakpoint === 'desktop' && window.innerWidth < 1280;
  const isTablet = breakpoint === 'tablet';
  const isMobile = breakpoint === 'mobile';

  // RightPanel 可见性：选中 issue → 自动打开
  const showRightPanel = rightPanelVisible || selectedIssueId !== null;

  return (
    <div
      className={cn('flex flex-col h-full bg-background', className)}
      data-testid="diagnostic-view"
    >
      {/* 主内容区：Sidebar + Center + RightPanel */}
      <div className="flex-1 flex min-h-0">
        {/* ── Sidebar ── */}
        {sidebar && (
          <aside
            className={cn(
              'shrink-0 border-r border-border overflow-y-auto transition-all duration-300',
              // Desktop Wide / Narrow: 正常宽度侧边栏
              (isDesktopWide || isDesktopNarrow) && 'w-56',
              // Tablet: 仅图标栏
              isTablet && 'w-12',
              // Mobile: 隐藏
              isMobile && 'w-0 overflow-hidden border-r-0',
            )}
            data-testid="diagnostic-sidebar"
          >
            <div className={cn(
              (isDesktopWide || isDesktopNarrow) && 'p-3',
              isTablet && 'p-1.5',
            )}>
              {sidebar}
            </div>
          </aside>
        )}

        {/* ── Center ── */}
        <main
          className="flex-1 min-w-0 overflow-y-auto"
          data-testid="diagnostic-center"
        >
          {center}
        </main>

        {/* ── RightPanel ── */}
        {rightPanel && (
          <>
            {/* Desktop Narrow / Tablet: 滑出抽屉遮罩 */}
            {(isDesktopNarrow || isTablet) && showRightPanel && (
              <div
                className="fixed inset-0 z-30 bg-black/20 transition-opacity duration-300"
                onClick={onRightPanelClose}
                data-testid="diagnostic-rightpanel-overlay"
              />
            )}

            {/* RightPanel 面板 */}
            <aside
              className={cn(
                'shrink-0 border-l border-border overflow-y-auto bg-card transition-all duration-300',
                // Desktop Wide: 固定宽度 384px
                isDesktopWide && showRightPanel && 'w-96',
                isDesktopWide && !showRightPanel && 'w-0 border-l-0 overflow-hidden',
                // Desktop Narrow: 滑出抽屉 (translateX)
                isDesktopNarrow && 'fixed top-0 right-0 z-40 h-full w-80 shadow-lg',
                isDesktopNarrow && (showRightPanel ? 'translate-x-0' : 'translate-x-full'),
                // Tablet: 全宽覆盖
                isTablet && 'fixed top-0 right-0 z-40 h-full w-full shadow-lg',
                isTablet && (showRightPanel ? 'translate-x-0' : 'translate-x-full'),
                // Mobile: 全屏
                isMobile && 'fixed inset-0 z-40',
                isMobile && (showRightPanel ? 'translate-x-0' : 'translate-x-full'),
              )}
              data-testid="diagnostic-rightpanel"
            >
              {rightPanel}
            </aside>
          </>
        )}
      </div>

      {/* ── BottomPanel ── */}
      {bottomPanel && (
        <footer
          className={cn(
            'shrink-0 border-t border-border bg-card',
            // Mobile: h-30
            isMobile && 'h-30',
            // 其他: 默认高度
            !isMobile && 'h-48',
          )}
          data-testid="diagnostic-bottompanel"
        >
          {bottomPanel}
        </footer>
      )}
    </div>
  );
}
