// src/components/settings/CategoryNav.tsx
// 系统设置页左侧分类导航 — 12 分类 + 搜索框 + 激活指示条
// Change #26 (ui-redesign): 从 5 分类扩展为 12 分类
// Prototype: aigc-desktop-ui.design/pages/settings.html

import { useState, useCallback } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SettingCategory } from '@shared/stores/appConfigStore';
import {
  Wrench,
  Palette,
  HardDrive,
  Bot,
  ListOrdered,
  Puzzle,
  Blocks,
  Bell,
  Keyboard,
  Shield,
  Activity,
  Info,
} from 'lucide-react';

interface CategoryDef {
  id: SettingCategory;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const CATEGORIES: CategoryDef[] = [
  { id: 'general', label: '通用', Icon: Wrench },
  { id: 'appearance', label: '外观', Icon: Palette },
  { id: 'storage', label: '存储与挂载', Icon: HardDrive },
  { id: 'ai-services', label: 'AI 服务', Icon: Bot },
  { id: 'task-queue', label: '任务队列', Icon: ListOrdered },
  { id: 'plugins', label: '插件', Icon: Puzzle },
  { id: 'models', label: '模型管理', Icon: Blocks },
  { id: 'notifications', label: '通知', Icon: Bell },
  { id: 'keyboard', label: '快捷键', Icon: Keyboard },
  { id: 'security', label: '安全与隐私', Icon: Shield },
  { id: 'diagnostics', label: '诊断与日志', Icon: Activity },
  { id: 'about', label: '关于', Icon: Info },
];

interface CategoryNavProps {
  /** 当前激活分类 */
  activeCategory: SettingCategory;
  /** 切换分类 */
  onCategoryChange: (category: SettingCategory) => void;
  /** 搜索值（受控） */
  searchValue?: string;
  /** 搜索变更回调 */
  onSearchChange?: (value: string) => void;
  className?: string;
}

export function CategoryNav({
  activeCategory,
  onCategoryChange,
  searchValue = '',
  onSearchChange,
  className,
}: CategoryNavProps) {
  const [localSearch, setLocalSearch] = useState(searchValue);

  const handleSearchChange = useCallback(
    (v: string) => {
      setLocalSearch(v);
      onSearchChange?.(v);
    },
    [onSearchChange],
  );

  const handleClearSearch = useCallback(() => {
    setLocalSearch('');
    onSearchChange?.('');
  }, [onSearchChange]);

  return (
    <aside
      className={cn('w-56 shrink-0 flex flex-col bg-sidebar border-r border-border', className)}
      role="navigation"
      aria-label="设置分类"
    >
      {/* 搜索框 */}
      <div className="px-3 pt-3 pb-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="搜索设置..."
            className="w-full h-8 pl-8 pr-8 text-xs bg-input border border-border rounded-md
                       text-foreground placeholder:text-muted-foreground/50
                       focus:outline-none focus:ring-1 focus:ring-primary/30 focus:border-primary/50"
          />
          {localSearch && (
            <button
              onClick={handleClearSearch}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-accent"
              aria-label="清空搜索"
            >
              <X className="w-3.5 h-3.5 text-muted-foreground" />
            </button>
          )}
        </div>
      </div>

      {/* 分类列表 */}
      <nav className="py-1 flex-1 overflow-y-auto">
        {CATEGORIES.map(({ id, label, Icon }) => {
          const isActive = id === activeCategory;
          return (
            <button
              key={id}
              onClick={() => onCategoryChange(id)}
              className={cn(
                'flex items-center gap-2 px-4 py-1.5 text-sm cursor-pointer relative w-full text-left transition-colors',
                isActive
                  ? 'bg-accent text-foreground'
                  : 'text-sidebar-foreground hover:bg-accent/50 hover:text-foreground',
              )}
              aria-current={isActive ? 'page' : undefined}
              data-category={id}
            >
              {/* 激活指示条 */}
              {isActive && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 rounded-r bg-primary" />
              )}
              <Icon className="w-[15px] h-[15px] shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
