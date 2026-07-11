// src/components/settings/CategoryNav.tsx
// 系统设置页左侧分类导航
// Contract: domain-models.md §9.1 SettingCategory = 'appearance' | 'workbench' | 'editor' | 'extensions' | 'about'
// Prototype: prototypes/system-settings.md §1 (外观/工作台/编辑器/扩展/关于)

import { cn } from '@/lib/utils';
import type { SettingCategory } from '@shared/stores/appConfigStore';
import {
  Palette,
  LayoutDashboard,
  Code2,
  Puzzle,
  Info,
} from 'lucide-react';

interface CategoryDef {
  id: SettingCategory;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const CATEGORIES: CategoryDef[] = [
  { id: 'appearance', label: '外观', Icon: Palette },
  { id: 'workbench', label: '工作台', Icon: LayoutDashboard },
  { id: 'editor', label: '编辑器', Icon: Code2 },
  { id: 'extensions', label: '扩展', Icon: Puzzle },
  { id: 'about', label: '关于', Icon: Info },
];

interface CategoryNavProps {
  /** 当前激活分类 */
  activeCategory: SettingCategory;
  /** 切换分类 */
  onCategoryChange: (category: SettingCategory) => void;
  /** 每个分类的设置项数量（用于 badge） */
  counts?: Partial<Record<SettingCategory, number>>;
  className?: string;
}

export function CategoryNav({
  activeCategory,
  onCategoryChange,
  counts,
  className,
}: CategoryNavProps) {
  return (
    <nav
      className={cn('flex flex-col w-48 shrink-0 border-r border-border bg-card p-2 gap-1', className)}
      role="navigation"
      aria-label="设置分类"
    >
      {CATEGORIES.map(({ id, label, Icon }) => {
        const isActive = id === activeCategory;
        const count = counts?.[id];
        return (
          <button
            key={id}
            onClick={() => onCategoryChange(id)}
            className={cn(
              'flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors text-left',
              isActive
                ? 'bg-primary/10 text-primary font-medium'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
            aria-current={isActive ? 'page' : undefined}
            data-category={id}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="flex-1 truncate">{label}</span>
            {count !== undefined && count > 0 && (
              <span
                className={cn(
                  'text-xs tabular-nums px-1.5 py-0.5 rounded',
                  isActive ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground',
                )}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
