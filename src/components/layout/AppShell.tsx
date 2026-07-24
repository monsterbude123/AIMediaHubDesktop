// src/components/layout/AppShell.tsx
// Workbench 容器入口 — 根据响应式断点切换 DesktopShell / MobileShell
// Design §2 — AppShell 职责: 条件渲染 isMobile ? MobileShell : DesktopShell

import { useLayoutStore } from '@shared/stores/layoutStore';
import { useResponsive } from '@shared/hooks/useResponsive';
import { useWorkbenchShortcuts } from '@shared/hooks/useWorkbenchShortcuts';
import DesktopShell from './DesktopShell';
import MobileShell from './MobileShell';

export default function AppShell() {
  // 激活响应式监听
  useResponsive();
  // 激活快捷键
  useWorkbenchShortcuts();

  const breakpoint = useLayoutStore((s) => s.breakpoint);

  if (breakpoint === 'mobile') {
    return <MobileShell />;
  }

  return <DesktopShell breakpoint={breakpoint} />;
}
