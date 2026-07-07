// src/components/layout/SidebarHeader.tsx
// Sidebar 头部 — 显示模块名 + 折叠按钮

import { ChevronLeft } from 'lucide-react';

interface SidebarHeaderProps {
  /** 模块显示名称 */
  title: string;
  /** 折叠回调 */
  onCollapse: () => void;
}

export default function SidebarHeader({ title, onCollapse }: SidebarHeaderProps) {
  return (
    <div className="flex items-center justify-between px-3 py-2.5 border-b border-border shrink-0">
      <span className="text-sm font-semibold truncate">{title}</span>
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
