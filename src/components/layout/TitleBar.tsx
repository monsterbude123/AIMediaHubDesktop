// src/components/layout/TitleBar.tsx
// 标题栏 — 重构：移除路由导航 Tab，保留应用标题 + 搜索入口
// Design §2 — 纯展示 + 全局搜索入口 + 命令面板入口

import { Search } from 'lucide-react';

export default function TitleBar() {
  return (
    <header className="h-11 border-b border-border bg-card flex items-center px-4 gap-2 shrink-0">
      {/* 应用标题 */}
      <span className="font-semibold text-sm mr-2">AIGC Media Hub</span>

      {/* 分隔 */}
      <div className="flex-1" />

      {/* 全局搜索入口 (占位) */}
      <button
        disabled
        className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-muted-foreground bg-accent/50 rounded opacity-50 cursor-not-allowed"
        aria-label="全局搜索"
      >
        <Search className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">搜索</span>
        <kbd className="hidden sm:inline text-[10px] px-1 py-0.5 bg-background border border-border rounded ml-1">
          ⌘K
        </kbd>
      </button>

      {/* 窗口控制占位 (Tauri 拖拽区域) */}
      <div className="w-20" data-tauri-drag-region />
    </header>
  );
}
