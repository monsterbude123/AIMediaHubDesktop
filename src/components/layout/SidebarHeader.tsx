// src/components/layout/SidebarHeader.tsx
// Sidebar 头部 — 显示模块名 + 折叠按钮
// 原型对齐: workbench.html L258-264

import { ChevronLeft } from 'lucide-react';

interface SidebarHeaderProps {
  /** 模块显示名称 */
  title: string;
  /** 折叠回调 */
  onCollapse: () => void;
}

export default function SidebarHeader({ title, onCollapse }: SidebarHeaderProps) {
  return (
    <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border">
      <span className="text-xs font-semibold uppercase tracking-wider truncate text-muted-foreground">
        {title}
      </span>
      <button
        onClick={onCollapse}
        className="p-0.5 rounded hover:bg-accent transition-colors"
        aria-label="折叠侧边栏"
      >
        <ChevronLeft className="w-4 h-4 text-muted-foreground" />
      </button>
    </div>
  );
}
