// QuickActionCard — 首页快捷操作卡片
// 原型: ui-ux-logic.md §1 QuickActionCard §2.2

import type { LucideIcon } from 'lucide-react';

export interface QuickActionCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  onClick: () => void;
  testId?: string;
}

export function QuickActionCard({
  icon: Icon,
  title,
  description,
  onClick,
  testId = 'welcome-quick-action',
}: QuickActionCardProps) {
  return (
    <button
      type="button"
      data-testid={testId}
      data-quick-action-title={title}
      onClick={onClick}
      className="p-4 rounded-lg cursor-pointer bg-card border border-border text-left transition-colors duration-200 hover:border-primary/30 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Icon className="w-5 h-5 mb-3 text-primary" aria-hidden="true" />
      <h3 className="text-sm font-medium mb-1 text-foreground">{title}</h3>
      <p className="text-xs text-muted-foreground">{description}</p>
    </button>
  );
}