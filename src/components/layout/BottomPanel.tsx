// src/components/layout/BottomPanel.tsx
// 底部面板 — 含 TabBar + Content
// Design §2 — 高度 = layoutStore.bottomPanelOpen ? bottomPanelHeight : 0

import { useCallback } from 'react';
import { ChevronDown } from 'lucide-react';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { usePanelStore } from '@shared/stores/panelStore';
import BottomPanelTabBar from './BottomPanelTabBar';
import BottomPanelContent from './BottomPanelContent';

export default function BottomPanel() {
  const bottomPanelOpen = useLayoutStore((s) => s.bottomPanelOpen);
  const bottomPanelHeight = useLayoutStore((s) => s.bottomPanelHeight);
  const toggleBottomPanel = useLayoutStore((s) => s.toggleBottomPanel);
  const activeTab = usePanelStore((s) => s.activeBottomPanelTab);
  const setActiveTab = usePanelStore((s) => s.setActiveBottomPanelTab);

  const handleCollapse = useCallback(() => {
    toggleBottomPanel();
  }, [toggleBottomPanel]);

  return (
    <div
      className="border-t border-border bg-card flex flex-col overflow-hidden transition-[height] duration-200 ease-out shrink-0"
      style={{ height: bottomPanelOpen ? bottomPanelHeight : 0 }}
    >
      {bottomPanelOpen && (
        <>
          {/* 头部：TabBar + 折叠按钮 */}
          <div className="flex items-center border-b border-border shrink-0">
            <BottomPanelTabBar activeTab={activeTab} onTabChange={setActiveTab} />
            <button
              onClick={handleCollapse}
              className="ml-auto px-2 py-1 hover:bg-accent transition-colors"
              aria-label="折叠底部面板"
            >
              <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
            </button>
          </div>

          {/* 内容 */}
          <BottomPanelContent activeTab={activeTab} />
        </>
      )}
    </div>
  );
}
