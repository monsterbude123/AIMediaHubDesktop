// src/components/layout/StatusBar.tsx
// 状态栏 — 显示连接状态、模块计数、面板开关
// 15-bottom-panel-problems: 增量新增「🔴 N 个问题」按钮联动 BottomPanel
// 16-bottom-panel-queue: 「📋 N 任务」按钮联动 BottomPanel Queue Tab (替换原静态 0 任务)
// 扩展自原有 StatusBar

import { useCallback } from 'react';
import { ChevronUp, ChevronDown, Package, ListTodo, AlertCircle } from 'lucide-react';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { usePanelStore } from '@shared/stores/panelStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useModuleRegistryStore } from '@shared/stores/moduleRegistryStore';
import { useProblemsData } from '@/hooks/useProblemsData';
import { useQueueStore } from '@stores/queueStore';

export default function StatusBar() {
  const bottomPanelOpen = useLayoutStore((s) => s.bottomPanelOpen);
  const toggleBottomPanel = useLayoutStore((s) => s.toggleBottomPanel);
  const setActiveBottomPanelTab = usePanelStore((s) => s.setActiveBottomPanelTab);
  const openModule = useWorkbenchStore((s) => s.openModule);
  const moduleCount = useModuleRegistryStore((s) => s.modules.size);
  const { data } = useProblemsData();
  const unresolvedCount = data?.unresolved ?? 0;
  // 16-bottom-panel-queue: 任务计数 (实时反映 useQueueStore.tasks.size)
  const taskCount = useQueueStore((s) => s.tasks.size);

  const handleToggleBottomPanel = useCallback(() => {
    toggleBottomPanel();
  }, [toggleBottomPanel]);

  const handleOpenAssets = useCallback(() => {
    openModule('assets');
  }, [openModule]);

  // 16-bottom-panel-queue: 「📋 N 任务」按钮 → 展开 + 切到 queue Tab
  // spec §S5: 联动调用顺序 toggleBottomPanel() 先 → setActiveBottomPanelTab() 后
  const handleOpenQueue = useCallback(() => {
    const layoutStore = useLayoutStore.getState();
    const panelStore = usePanelStore.getState();
    if (!layoutStore.bottomPanelOpen) {
      layoutStore.toggleBottomPanel();
    }
    panelStore.setActiveBottomPanelTab('queue');
  }, []);

  // 15-bottom-panel-problems: 联动 → 展开 + 切到 problems Tab
  // spec §S3：再次点击 → 折叠（activeTab 保持 problems）
  const handleOpenProblems = useCallback(() => {
    const store = useLayoutStore.getState();
    if (!store.bottomPanelOpen) {
      store.toggleBottomPanel();
    }
    setActiveBottomPanelTab('problems');
  }, [setActiveBottomPanelTab]);

  // spec §I3 计数显示规则：0 → 绿色「无问题」/ 1-9 → 「🔴 N 个问题」/ ≥10 → 「🔴 9+ 个问题」
  const problemsLabel =
    unresolvedCount === 0
      ? '无问题'
      : unresolvedCount >= 10
        ? '🔴 9+ 个问题'
        : `🔴 ${unresolvedCount} 个问题`;

  return (
    <footer className="h-7 border-t border-border bg-card flex items-center px-3 text-xs text-muted-foreground shrink-0 select-none">
      {/* 左侧 */}
      <div className="flex items-center gap-3">
        {/* 连接状态 */}
        <span className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
          就绪
        </span>

        {/* 模块计数 */}
        <button
          onClick={handleOpenAssets}
          className="flex items-center gap-1 hover:text-foreground transition-colors"
          title="打开资产管理"
        >
          <Package className="w-3 h-3" />
          <span>{moduleCount} 模块</span>
        </button>

        {/* 任务计数 (16-bottom-panel-queue) */}
        <button
          onClick={handleOpenQueue}
          data-testid="statusbar-queue-button"
          className="flex items-center gap-1 hover:text-foreground transition-colors"
          title="打开任务队列"
          aria-label={`${taskCount} 个任务`}
        >
          <ListTodo className="w-3 h-3" />
          <span>📋 {taskCount} 任务</span>
        </button>

        {/* 15: 问题计数（spec I3） */}
        <button
          onClick={handleOpenProblems}
          data-testid="statusbar-problems-button"
          className={`flex items-center gap-1 hover:text-foreground transition-colors ${
            unresolvedCount === 0 ? 'text-green-400' : 'text-red-400'
          }`}
          title="打开问题面板"
          aria-label={`${unresolvedCount} 个未解决问题`}
        >
          {unresolvedCount === 0 ? (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
              <span>{problemsLabel}</span>
            </>
          ) : (
            <>
              <AlertCircle className="w-3 h-3" />
              <span>{problemsLabel}</span>
            </>
          )}
        </button>
      </div>

      {/* 中间 */}
      <div className="flex-1" />

      {/* 右侧 */}
      <div className="flex items-center gap-3">
        <span>模型: —</span>
        <span>AIGC Media Hub v3</span>

        {/* BottomPanel 展开/折叠 */}
        <button
          onClick={handleToggleBottomPanel}
          className="flex items-center gap-0.5 hover:text-foreground transition-colors"
          aria-label={bottomPanelOpen ? '折叠底部面板' : '展开底部面板'}
        >
          {bottomPanelOpen ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
    </footer>
  );
}
