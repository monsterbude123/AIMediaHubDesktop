// src/components/layout/RightPanel.tsx
// 右侧面板 — Phase 1 占位壳
// Design §2 — 宽度 = layoutStore.rightPanelOpen ? rightPanelWidth : 0

import { useCallback } from 'react';
import { ChevronRight } from 'lucide-react';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { usePanelStore } from '@shared/stores/panelStore';
import type { RightPanelTab as RightPanelTabType } from '@shared/types/workbench';

const TAB_CONFIG: { id: RightPanelTabType; label: string }[] = [
  { id: 'metadata', label: '元数据' },
  { id: 'properties', label: '属性' },
  { id: 'tags', label: '标签' },
];

export default function RightPanel() {
  const rightPanelOpen = useLayoutStore((s) => s.rightPanelOpen);
  const rightPanelWidth = useLayoutStore((s) => s.rightPanelWidth);
  const toggleRightPanel = useLayoutStore((s) => s.toggleRightPanel);
  const activeTab = usePanelStore((s) => s.activeRightPanelTab);
  const setActiveTab = usePanelStore((s) => s.setActiveRightPanelTab);

  const handleCollapse = useCallback(() => {
    toggleRightPanel();
  }, [toggleRightPanel]);

  return (
    <aside
      className="border-l border-border bg-card flex flex-col overflow-hidden transition-[width] duration-200 ease-out shrink-0"
      style={{ width: rightPanelOpen ? rightPanelWidth : 0 }}
    >
      {rightPanelOpen && (
        <>
          {/* 头部 */}
          <div className="flex items-center border-b border-border shrink-0">
            <div className="flex" role="tablist">
              {TAB_CONFIG.map((tab) => (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors border-b-2 ${
                    activeTab === tab.id
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              onClick={handleCollapse}
              className="ml-auto px-2 py-1 hover:bg-accent transition-colors"
              aria-label="折叠右侧面板"
            >
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
            </button>
          </div>

          {/* 内容占位 */}
          <div className="flex-1 flex items-center justify-center p-4">
            <p className="text-xs text-muted-foreground text-center">
              {activeTab === 'metadata' && '元数据面板 — Phase 1 占位'}
              {activeTab === 'properties' && '属性面板 — Phase 1 占位'}
              {activeTab === 'tags' && '标签面板 — Phase 1 占位'}
            </p>
          </div>
        </>
      )}
    </aside>
  );
}
