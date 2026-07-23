// NavLink — 侧边栏导航链接
// 原型: ui-ux-logic.md §1 SidebarNav §2.2

import type { LucideIcon } from 'lucide-react';

export interface NavLinkProps {
  icon: LucideIcon;
  label: string;
  href: string;
  isActive: boolean;
  onClick: (href: string) => void;
  badge?: number;
}

export function NavLink({
  icon: Icon,
  label,
  href,
  isActive,
  onClick,
  badge,
}: NavLinkProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={() => onClick(href)}
      className={`
        flex items-center gap-2 px-3 py-2 rounded-md transition-colors duration-150 text-sm w-full text-left
        focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2
        ${isActive
          ? 'bg-sidebar-accent text-foreground [&>svg]:text-primary'
          : 'text-sidebar-foreground hover:bg-hover'
        }
      `}
    >
      <Icon
        className={`w-4 h-4 shrink-0 ${isActive ? 'text-primary' : 'text-sidebar-foreground'}`}
        aria-hidden="true"
      />
      <span className="truncate">{label}</span>
      {badge != null && badge > 0 && (
        <span className="ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-primary-muted text-primary min-w-[18px] text-center">
          {badge}
        </span>
      )}
    </button>
  );
}
