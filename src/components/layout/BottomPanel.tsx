// BottomPanel — 底部面板 (动态 Tab，按模块切换)
// 26-ui-redesign: BottomPanel 动态化 — Tab 列表由当前激活模块决定
// 原型对齐: assets.html L607-646, workbench.html L408-461, diagnostic.html L517-536, plugins.html L680-721

import { useLayoutStore } from '@shared/stores/layoutStore';
import { usePanelStore } from '@shared/stores/panelStore';
import { useWorkbenchStore, selectActiveTabModuleId } from '@shared/stores/workbenchStore';
import type { BottomPanelTab } from '@shared/types/workbench';
import { ScrollText, Monitor, AlertCircle, Bell, Zap } from 'lucide-react';
import { LogsView } from '@/components/bottom-panel/logs';
import BottomPanelProblemsView from '@/components/bottom-panel/BottomPanelProblemsView';
import BottomPanelQueueView from '@/components/bottom-panel/queue/BottomPanelQueueView';

// ── 模块 → BottomPanel Tab 配置 ──

interface BottomTabDef {
  id: BottomPanelTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MODULE_BOTTOM_TABS: Record<string, BottomTabDef[]> = {
  assets: [
    { id: 'logs', label: '日志', icon: ScrollText },
    { id: 'output', label: '输出', icon: Monitor },
    { id: 'problems', label: '问题', icon: AlertCircle },
  ],
  workbench: [
    { id: 'notifications', label: '通知', icon: Bell },
    { id: 'logs', label: '系统日志', icon: ScrollText },
    { id: 'problems', label: '问题', icon: AlertCircle },
  ],
  diagnostic: [
    { id: 'logs', label: '实时日志', icon: ScrollText },
    { id: 'problems', label: '问题', icon: AlertCircle },
    { id: 'events', label: '事件', icon: Zap },
  ],
  plugins: [
    { id: 'logs', label: '日志', icon: ScrollText },
    { id: 'output', label: '输出', icon: Monitor },
  ],
};

const DEFAULT_BOTTOM_TABS: BottomTabDef[] = MODULE_BOTTOM_TABS.assets;

/** 获取模块对应的 BottomPanel Tab 列表 */
export function getBottomPanelTabsForModule(moduleId: string | null): BottomTabDef[] {
  if (!moduleId) return DEFAULT_BOTTOM_TABS;
  return MODULE_BOTTOM_TABS[moduleId] ?? [];
}

/** 模块是否拥有 BottomPanel */
export function hasBottomPanelForModule(moduleId: string | null): boolean {
  if (!moduleId) return true; // workbench / welcome 默认显示
  return moduleId in MODULE_BOTTOM_TABS;
}

export default function BottomPanel() {
  const bottomPanelExpanded = useLayoutStore((s) => s.bottomPanelExpanded);
  const bottomPanelHeight = useLayoutStore((s) => s.bottomPanelHeight);
  const activeTab = usePanelStore((s) => s.activeBottomPanelTab);
  const setActiveTab = usePanelStore((s) => s.setActiveBottomPanelTab);
  const activeModuleId = useWorkbenchStore(selectActiveTabModuleId);

  const tabs = getBottomPanelTabsForModule(activeModuleId);

  // 当前 Tab 不在模块 Tab 列表中时，回退到第一个
  const effectiveTab = tabs.find((t) => t.id === activeTab)?.id ?? tabs[0]?.id;

  if (!bottomPanelExpanded || tabs.length === 0) return null;

  return (
    <div
      className="shrink-0 flex flex-col border-t bg-card border-border"
      style={{ height: bottomPanelHeight }}
    >
      {/* Tabs */}
      <div className="flex items-end h-7 shrink-0 border-b px-2 gap-0 border-border" role="tablist">
        {tabs.map((tab) => {
          const isActive = tab.id === effectiveTab;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`h-full flex items-center px-2.5 text-xs transition-colors ${
                isActive
                  ? 'text-foreground border-b-2 -mb-px border-primary'
                  : 'text-muted-foreground'
              }`}
            >
              <Icon className="w-3 h-3 mr-1" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-3 py-1.5 font-mono text-[11px] space-y-0.5 bg-background">
        {effectiveTab === 'logs' && <LogsView />}
        {effectiveTab === 'output' && <OutputPlaceholder />}
        {effectiveTab === 'problems' && <BottomPanelProblemsView />}
        {effectiveTab === 'queue' && <BottomPanelQueueView />}
        {effectiveTab === 'notifications' && <NotificationsPlaceholder />}
        {effectiveTab === 'events' && <EventsPlaceholder />}
      </div>
    </div>
  );
}

function OutputPlaceholder() {
  return (
    <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
      <p>输出面板预留</p>
    </div>
  );
}

function NotificationsPlaceholder() {
  return (
    <div className="flex gap-2">
      <span className="shrink-0 text-muted-foreground">14:32:01</span>
      <span className="text-state-info">[NOTICE]</span>
      <span className="text-subtle-foreground">插件 metadata-extractor 已更新到 v2.1.0</span>
    </div>
  );
}

function EventsPlaceholder() {
  return (
    <div className="flex gap-2">
      <span className="shrink-0 text-muted-foreground">16:45:35</span>
      <span className="text-state-info">[EVENT]</span>
      <span className="text-subtle-foreground">服务健康检查完成 — 5/6 正常</span>
    </div>
  );
}
