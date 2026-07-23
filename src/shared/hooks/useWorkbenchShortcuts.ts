// src/shared/hooks/useWorkbenchShortcuts.ts
// Workbench 键盘快捷键
// Design §T24 — ⌘+B/J/W/\ 等快捷键

import { useEffect } from 'react';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import { useModuleRegistryStore, selectOrderedModules } from '@shared/stores/moduleRegistryStore';

export function useWorkbenchShortcuts() {
  const toggleSidebar = useLayoutStore((s) => s.toggleSidebar);
  const toggleBottomPanel = useLayoutStore((s) => s.toggleBottomPanel);
  const closeTab = useWorkbenchStore((s) => s.closeTab);
  const root = useWorkbenchStore((s) => s.root);
  const activeLeafId = useWorkbenchStore((s) => s.activeLeafId);
  const openModule = useWorkbenchStore((s) => s.openModule);
  const breakpoint = useLayoutStore((s) => s.breakpoint);

  useEffect(() => {
    if (breakpoint === 'mobile') return; // 移动端不触发快捷键

    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;

      // ⌘+B — 切换 Sidebar
      if (mod && e.key === 'b') {
        e.preventDefault();
        toggleSidebar();
        return;
      }

      // Ctrl+` — 切换 BottomPanel (对齐 §6.1 规格)
      if (mod && e.key === '`') {
        e.preventDefault();
        toggleBottomPanel();
        return;
      }

      // ⌘+W — 关闭当前 Tab
      if (mod && e.key === 'w') {
        e.preventDefault();
        // 查找活跃 Leaf 的活跃 Tab
        if (activeLeafId) {
          function findLeafActiveTabId(node: typeof root): string | null {
            if (node.type === 'leaf' && node.id === activeLeafId) return node.activeTabId;
            if (node.type === 'split') {
              for (const child of node.children) {
                const id = findLeafActiveTabId(child);
                if (id !== null) return id;
              }
            }
            return null;
          }
          const activeTabId = findLeafActiveTabId(root);
          if (activeTabId) {
            closeTab(activeTabId);
          }
        }
        return;
      }

      // ⌘+1~5 — 切换 ActivityBar 模块
      if (mod && e.key >= '1' && e.key <= '5') {
        e.preventDefault();
        const modules = selectOrderedModules(useModuleRegistryStore.getState());
        const idx = parseInt(e.key) - 1;
        if (idx < modules.length) {
          openModule(modules[idx].id);
        }
        return;
      }

      // ESC — 取消拖拽/关闭菜单
      if (e.key === 'Escape') {
        // workbenchStore 清除拖拽状态
        const store = useWorkbenchStore.getState();
        if (store.draggingTab) {
          store.setDraggingTab(null);
          store.setDropZone(null);
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [toggleSidebar, toggleBottomPanel, closeTab, root, activeLeafId, openModule, breakpoint]);
}
