// src/shared/hooks/useKeyboardShortcuts.ts
// Phase 4 — 通用键盘快捷键 Hook
// Design §4.1 — 回调式快捷键注册，每个 handler 独立可选

import { useEffect } from 'react';

export interface KeyboardShortcutHandlers {
  onCommandPalette?: () => void;
  onToggleSidebar?: () => void;
  onToggleBottomPanel?: () => void;
  onCloseTab?: () => void;
  onReopenTab?: () => void;
  onEscape?: () => void;
  onModuleSwitch?: (index: number) => void;
}

export function useKeyboardShortcuts(handlers: KeyboardShortcutHandlers): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;

      // ⌘K / Ctrl+K — Command Palette
      if (mod && e.key === 'k' && handlers.onCommandPalette) {
        e.preventDefault();
        handlers.onCommandPalette();
        return;
      }

      // ⌘B / Ctrl+B — Toggle Sidebar
      if (mod && e.key === 'b' && handlers.onToggleSidebar) {
        e.preventDefault();
        handlers.onToggleSidebar();
        return;
      }

      // ⌘J / Ctrl+J — Toggle Bottom Panel
      if (mod && e.key === 'j' && handlers.onToggleBottomPanel) {
        e.preventDefault();
        handlers.onToggleBottomPanel();
        return;
      }

      // ⌘W / Ctrl+W — Close Tab
      if (mod && e.key === 'w' && handlers.onCloseTab) {
        e.preventDefault();
        handlers.onCloseTab();
        return;
      }

      // ⌘⇧T / Ctrl+Shift+T — Reopen Tab
      if (mod && e.shiftKey && e.key === 'T' && handlers.onReopenTab) {
        e.preventDefault();
        handlers.onReopenTab();
        return;
      }

      // ⌘1-9 / Ctrl+1-9 — Module Switch
      if (mod && e.key >= '1' && e.key <= '9' && handlers.onModuleSwitch) {
        e.preventDefault();
        const index = parseInt(e.key) - 1;
        handlers.onModuleSwitch(index);
        return;
      }

      // Escape — close overlay
      if (e.key === 'Escape' && handlers.onEscape) {
        handlers.onEscape();
        return;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [
    handlers.onCommandPalette,
    handlers.onToggleSidebar,
    handlers.onToggleBottomPanel,
    handlers.onCloseTab,
    handlers.onReopenTab,
    handlers.onEscape,
    handlers.onModuleSwitch,
  ]);
}
