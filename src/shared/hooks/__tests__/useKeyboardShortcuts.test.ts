// src/shared/hooks/__tests__/useKeyboardShortcuts.test.ts
// Phase 4: useKeyboardShortcuts 测试

import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useKeyboardShortcuts } from '../useKeyboardShortcuts';
import type { KeyboardShortcutHandlers } from '../useKeyboardShortcuts';

function fireKeyDown(key: string, options: Partial<KeyboardEventInit> = {}) {
  document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...options }));
}

function fireMod(key: string, options: Partial<KeyboardEventInit> = {}) {
  // ctrlKey ensures Windows/Linux compatibility
  fireKeyDown(key, { ctrlKey: true, ...options });
}

describe('useKeyboardShortcuts (Phase 4 ADDED)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('⌘K 触发 onCommandPalette', () => {
    const onCommandPalette = vi.fn();
    renderHook(() => useKeyboardShortcuts({ onCommandPalette }));
    fireMod('k');
    expect(onCommandPalette).toHaveBeenCalledTimes(1);
  });

  it('⌘B 触发 onToggleSidebar', () => {
    const onToggleSidebar = vi.fn();
    renderHook(() => useKeyboardShortcuts({ onToggleSidebar }));
    fireMod('b');
    expect(onToggleSidebar).toHaveBeenCalledTimes(1);
  });

  it('⌘J 触发 onToggleBottomPanel', () => {
    const onToggleBottomPanel = vi.fn();
    renderHook(() => useKeyboardShortcuts({ onToggleBottomPanel }));
    fireMod('j');
    expect(onToggleBottomPanel).toHaveBeenCalledTimes(1);
  });

  it('⌘W 触发 onCloseTab', () => {
    const onCloseTab = vi.fn();
    renderHook(() => useKeyboardShortcuts({ onCloseTab }));
    fireMod('w');
    expect(onCloseTab).toHaveBeenCalledTimes(1);
  });

  it('⌘⇧T 触发 onReopenTab', () => {
    const onReopenTab = vi.fn();
    renderHook(() => useKeyboardShortcuts({ onReopenTab }));
    fireKeyDown('T', { ctrlKey: true, shiftKey: true });
    expect(onReopenTab).toHaveBeenCalledTimes(1);
  });

  it('⌘1-9 触发 onModuleSwitch(index)', () => {
    const onModuleSwitch = vi.fn();
    renderHook(() => useKeyboardShortcuts({ onModuleSwitch }));

    fireMod('1');
    expect(onModuleSwitch).toHaveBeenCalledWith(0);

    fireMod('5');
    expect(onModuleSwitch).toHaveBeenCalledWith(4);

    fireMod('9');
    expect(onModuleSwitch).toHaveBeenCalledWith(8);
  });

  it('Escape 触发 onEscape', () => {
    const onEscape = vi.fn();
    renderHook(() => useKeyboardShortcuts({ onEscape }));
    fireKeyDown('Escape');
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it('未注册的 handler 不会抛错', () => {
    renderHook(() => useKeyboardShortcuts({}));
    // Should not throw
    fireMod('k');
    fireMod('b');
    fireKeyDown('Escape');
  });

  it('metaKey 也能触发快捷键 (Mac)', () => {
    const onToggleSidebar = vi.fn();
    renderHook(() => useKeyboardShortcuts({ onToggleSidebar }));
    fireKeyDown('b', { metaKey: true });
    expect(onToggleSidebar).toHaveBeenCalledTimes(1);
  });

  it('无 modifier 时不触发快捷键', () => {
    const onToggleSidebar = vi.fn();
    renderHook(() => useKeyboardShortcuts({ onToggleSidebar }));
    fireKeyDown('b');
    expect(onToggleSidebar).not.toHaveBeenCalled();
  });

  it('cleanup 时移除事件监听', () => {
    const onEscape = vi.fn();
    const { unmount } = renderHook(() => useKeyboardShortcuts({ onEscape }));

    fireKeyDown('Escape');
    expect(onEscape).toHaveBeenCalledTimes(1);

    unmount();

    fireKeyDown('Escape');
    expect(onEscape).toHaveBeenCalledTimes(1); // unchanged after unmount
  });
});
