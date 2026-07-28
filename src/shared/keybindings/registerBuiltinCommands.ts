// src/shared/keybindings/registerBuiltinCommands.ts
// æ³¨å†Œ builtin vscode-style commandsï¼ˆç»‘å®šåˆ° layout/workbench storesï¼‰

import { registerShortcut } from './keybindingApi';
import { useLayoutStore } from '@shared/stores/layoutStore';
import { useWorkbenchStore } from '@shared/stores/workbenchStore';
import {
  useModuleRegistryStore,
  selectOrderedModules,
} from '@shared/stores/moduleRegistryStore';

let registered = false;

export function registerBuiltinCommands(): () => void {
  if (registered) return () => {};
  registered = true;

  const unsubs: Array<() => void> = [];

  unsubs.push(
    registerShortcut('workbench.toggleSidebar', () => {
      useLayoutStore.getState().toggleSidebar();
    }),
  );

  unsubs.push(
    registerShortcut('workbench.toggleBottomPanel', () => {
      useLayoutStore.getState().toggleBottomPanel();
    }),
  );

  unsubs.push(
    registerShortcut('workbench.toggleCommandPalette', () => {
      useLayoutStore.getState().openCommandPalette();
    }),
  );

  unsubs.push(
    registerShortcut('workbench.closeTab', () => {
      const ws = useWorkbenchStore.getState();
      const root = ws.root;
      const activeLeafId = ws.activeLeafId;
      if (!activeLeafId) return;
      function findActive(node: typeof root): string | null {
        if (node.type === 'leaf' && node.id === activeLeafId) return node.activeTabId;
        if (node.type === 'split') {
          for (const c of node.children) {
            const id = findActive(c);
            if (id !== null) return id;
          }
        }
        return null;
      }
      const activeTabId = findActive(root);
      if (activeTabId) ws.closeTab(activeTabId);
    }),
  );

  unsubs.push(
    registerShortcut('module.switch', (args) => {
      const idx = args?.index;
      if (typeof idx !== 'number') return;
      const modules = selectOrderedModules(useModuleRegistryStore.getState());
      if (idx < modules.length) {
        const m = modules[idx];
        useLayoutStore.getState().activateModule(m.id);
        useWorkbenchStore.getState().openModule(m.id);
      }
    }),
  );

  return () => {
    for (const u of unsubs) u();
    registered = false;
  };
}