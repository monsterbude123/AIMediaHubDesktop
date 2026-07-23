// ActivityBarIcon — 活动栏图标 (40×40px)
// 原型: ui-ux-logic.md §1 ActivityBarIcon, §2.2 交互状态表

import type { LucideIcon } from 'lucide-react';

export interface ActivityBarIconProps {
  icon: LucideIcon;
  label: string;
  moduleId: string;
  isActive: boolean;
  onClick: (moduleId: string) => void;
}

export function ActivityBarIcon({
  icon: Icon,
  label,
  moduleId,
  isActive,
  onClick,
}: ActivityBarIconProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={() => onClick(moduleId)}
      className={`
        relative w-10 h-10 flex items-center justify-center rounded-lg
        transition-colors duration-150
        focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2
        ${isActive ? 'bg-accent text-primary' : 'text-muted-foreground hover:bg-hover'}
      `}
    >
      {isActive && (
        <span
          className="absolute left-0 top-2 bottom-2 w-0.5 bg-primary rounded-r-full"
          aria-hidden="true"
        />
      )}
      <Icon className="w-5 h-5" aria-hidden="true" />
    </button>
  );
}
