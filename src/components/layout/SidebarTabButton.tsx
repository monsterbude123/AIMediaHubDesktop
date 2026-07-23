// SidebarTabButton — 侧边栏 Tab 按钮
// Phase 2: ADDED — 从 SidebarTabBar 内联抽取为独立组件

export interface SidebarTabButtonProps {
  label: string;
  isActive: boolean;
  onClick: () => void;
}

export default function SidebarTabButton({ label, isActive, onClick }: SidebarTabButtonProps) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={isActive}
      onClick={onClick}
      className={`flex-1 h-9 flex items-center justify-center text-xs border-b-2 transition-colors ${
        isActive
          ? 'text-foreground border-primary'
          : 'text-muted-foreground border-transparent hover:text-foreground'
      }`}
    >
      {label}
    </button>
  );
}
