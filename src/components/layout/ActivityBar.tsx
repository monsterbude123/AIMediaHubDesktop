// ActivityBar — 模块图标栏 (w-12)
// Phase 2: Props 化 — modules, activeModuleId, breakpoint, onActivate
// 原型对齐: contract component-props.md §1.3

import type { ModuleDef } from '@shared/types/workbench';
import {
  FolderOpen,
  Bot,
  ListTodo,
  Tags,
  Puzzle,
  Cpu,
  Activity,
  Settings,
} from 'lucide-react';

export interface ActivityBarProps {
  modules: ModuleDef[];
  activeModuleId: string | null;
  breakpoint: 'desktop' | 'tablet' | 'mobile';
  onActivate: (moduleId: string) => void;
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  FolderOpen,
  Bot,
  ListTodo,
  Tags,
  Puzzle,
  Cpu,
  Activity,
  Settings,
};

export default function ActivityBar({ modules, activeModuleId, breakpoint, onActivate }: ActivityBarProps) {
  return (
    <nav
      data-testid="activity-bar"
      data-breakpoint={breakpoint}
      className="w-12 shrink-0 flex flex-col items-center py-1.5 gap-0.5 bg-card border-r border-border"
      role="navigation"
      aria-label="模块导航"
      tabIndex={-1}
    >
      {/* F7 修复: 过滤掉 system-settings — 它在底部独立硬编码齿轮中展示,不在主区渲染(避免双齿轮 + 符合 settings.html 原型) */}
      {modules.filter((m) => m.id !== 'system-settings').map((mod, idx) => {
        const isActive = activeModuleId === mod.id;
        const Icon = ICON_MAP[mod.icon];
        // 为 E2E-03 快捷键模块切换测试提供稳定的 data-testid（module-1..module-9）
        const shortIdx = idx + 1;
        return (
          <button
            key={mod.id}
            type="button"
            data-testid={`activity-bar-btn-${mod.id}`}
            data-module-index={shortIdx}
            data-module-id={mod.id}
            onClick={() => onActivate(mod.id)}
            aria-label={mod.name}
            aria-current={isActive ? 'true' : undefined}
            className={`w-12 h-12 flex items-center justify-center relative transition-colors duration-150 ${
              isActive
                ? 'text-primary bg-hover'
                : 'text-muted-foreground hover:bg-hover'
            }`}
          >
            {isActive && (
              <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-primary" aria-hidden="true" />
            )}
            {Icon ? <Icon className="w-5 h-5" /> : <span className="text-xs">{mod.name[0]}</span>}
          </button>
        );
      })}

      <div className="flex-1" />
      <div className="w-8 my-1 h-px bg-border" role="separator" aria-hidden="true" />
      <button
        type="button"
        onClick={() => onActivate('system-settings')}
        aria-label="系统设置"
        aria-current={activeModuleId === 'system-settings' ? 'true' : undefined}
        className={`w-12 h-12 flex items-center justify-center relative transition-colors duration-150 ${
          activeModuleId === 'system-settings'
            ? 'text-primary bg-hover'
            : 'text-muted-foreground hover:bg-hover'
        }`}
      >
        {activeModuleId === 'system-settings' && (
          <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-primary" aria-hidden="true" />
        )}
        <Settings className="w-5 h-5" />
      </button>
    </nav>
  );
}