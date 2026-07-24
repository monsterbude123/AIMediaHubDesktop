// TitleBar — 标题栏 (h-11)
// Phase 2: Props 化 — version + onSearchFocus, AppIcon (Cpu)
// 原型对齐: contract component-props.md §1.2

import { Search, Cpu } from 'lucide-react';

export interface TitleBarProps {
  version: string;
  onSearchFocus: () => void;
}

export default function TitleBar({ version, onSearchFocus }: TitleBarProps) {
  return (
    <header data-testid="titlebar" className="h-11 shrink-0 flex items-center px-4 gap-3 bg-card border-b border-border" role="banner">
      {/* AppIcon */}
      <button
        type="button"
        className="w-6 h-6 rounded-md bg-primary flex items-center justify-center shrink-0"
        aria-label="应用图标"
      >
        <Cpu className="w-3.5 h-3.5 text-primary-foreground" aria-hidden="true" />
      </button>

      {/* AppTitle */}
      <span className="font-semibold text-sm text-foreground">AIGC Media Hub</span>

      <div className="flex-1" />

      {/* SearchTrigger */}
      <button
        type="button"
        onClick={onSearchFocus}
        className="flex items-center gap-2 px-3 py-1.5 rounded-md text-xs bg-muted text-muted-foreground hover:bg-accent transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        title="搜索 (⌘K)"
        aria-label="打开搜索面板"
      >
        <Search className="w-3.5 h-3.5" aria-hidden="true" />
        <span>搜索...</span>
        <kbd className="px-1 py-0.5 rounded text-[10px] bg-subtle text-muted-foreground">
          ⌘K
        </kbd>
      </button>

      {/* Version Badge */}
      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-primary-muted text-primary">
        v{version}
      </span>
    </header>
  );
}
