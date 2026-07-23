// TitleBar — 标题栏 (h-11)
// 00-foundation: Props 化 version + onSearchFocus, CommandPaletteTrigger
// 原型对齐: ui-ux-logic.md §1 TitleBar

import { Search } from 'lucide-react';

export interface TitleBarProps {
  version: string;
  onSearchFocus: () => void;
}

export default function TitleBar({ version, onSearchFocus }: TitleBarProps) {
  return (
    <header className="h-11 shrink-0 flex items-center px-4 gap-3 bg-card border-b border-border">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-foreground">AIGC Media Hub</span>
      </div>

      <div className="flex-1" />

      {/* CommandPaletteTrigger — 点击打开搜索/命令面板 */}
      <button
        type="button"
        onClick={onSearchFocus}
        className="flex items-center gap-2 px-3 py-1 rounded-md text-xs bg-muted text-muted-foreground border border-border-subtle hover:bg-accent transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        title="搜索 (⌘K)"
        aria-label="打开搜索面板"
      >
        <Search className="w-3.5 h-3.5" aria-hidden="true" />
        <span>搜索...</span>
        <kbd className="px-1 py-0.5 rounded text-[10px] bg-subtle text-muted-foreground">
          ⌘K
        </kbd>
      </button>

      <div className="flex items-center gap-1">
        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-primary-muted text-primary">
          v{version}
        </span>
      </div>
    </header>
  );
}
