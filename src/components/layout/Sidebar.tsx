// Sidebar — 模块抽屉容器
// Phase 2: Props 化 — moduleId, moduleName, sidebarTabs, width, onResize
// 原型对齐: contract component-props.md §1.5

import { useState } from 'react';
import SidebarTabButton from './SidebarTabButton';
import type { SidebarTabDef } from '@shared/types/workbench';
import { X } from 'lucide-react';

export interface SidebarProps {
  moduleId: string | null;
  moduleName: string;
  sidebarTabs: SidebarTabDef[];
  width: number;
  onResize: (width: number) => void;
}

export default function Sidebar({ moduleId, moduleName, sidebarTabs, width }: SidebarProps) {
  const [activeTabId, setActiveTabId] = useState<string>(
    sidebarTabs[0]?.id ?? ''
  );

  const hasTabs = sidebarTabs.length > 0;
  const showEmpty = !moduleId || !hasTabs;

  return (
    <aside
      data-testid="sidebar"
      className="shrink-0 flex flex-col bg-sidebar border-r border-border"
      style={{ width: `${width}px` }}
      role="complementary"
      aria-label="侧边栏"
      tabIndex={-1}
    >
      {/* Header */}
      <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-border-subtle">
        <span className="text-xs font-semibold uppercase tracking-wider truncate text-muted-foreground">
          {moduleName || '侧边栏'}
        </span>
        <button
          type="button"
          className="p-0.5 rounded transition-colors hover:bg-hover text-muted-foreground"
          aria-label="折叠侧边栏"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {!showEmpty ? (
        <>
          {/* TabBar */}
          <div className="flex border-b border-border-subtle" role="tablist">
            {sidebarTabs.map((tab) => (
              <SidebarTabButton
                key={tab.id}
                label={tab.label}
                isActive={tab.id === activeTabId}
                onClick={() => setActiveTabId(tab.id)}
              />
            ))}
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto min-h-0 py-1">
            {(() => {
              const activeTab = sidebarTabs.find((t) => t.id === activeTabId);
              if (activeTab?.component) {
                const Comp = activeTab.component;
                return <Comp />;
              }
              return null;
            })()}
          </div>
        </>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 p-4">
          <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-muted">
            <span className="text-xs text-muted-foreground">—</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {!moduleId ? '未选择模块' : '此模块没有侧边栏内容'}
          </p>
        </div>
      )}
    </aside>
  );
}
