import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAppConfigStore } from '@/shared/stores/appConfigStore';

describe('useAppConfigStore (Contract)', () => {
  beforeEach(() => {
    act(() => {
      useAppConfigStore.getState().resetAll();
    });
  });

  it('happy: getSetting("ui.theme") 返回当前主题值', () => {
    const { result } = renderHook(() => useAppConfigStore());
    const theme = result.current.getSetting<string>('ui.theme');
    expect(['light', 'dark', 'system']).toContain(theme);
  });

  it('error: getSetting("non.existent") 抛出 E_CONFIG_SETTING_ID_INVALID', () => {
    const { result } = renderHook(() => useAppConfigStore());
    expect(() => result.current.getSetting('non.existent'))
      .toThrow(/E_CONFIG_SETTING_ID_INVALID/);
  });

  it('happy: setSetting("ui.theme", "dark") 后 getSetting 返回 "dark"', () => {
    const { result } = renderHook(() => useAppConfigStore());
    act(() => {
      result.current.setSetting('ui.theme', 'dark');
    });
    expect(result.current.getSetting<string>('ui.theme')).toBe('dark');
  });

  it('error: setSetting("ui.theme", "invalid") 抛出 E_CONFIG_THEME_INVALID', () => {
    const { result } = renderHook(() => useAppConfigStore());
    expect(() => result.current.setSetting('ui.theme', 'invalid'))
      .toThrow(/E_CONFIG_THEME_INVALID/);
  });

  it('happy: resetAll() 后所有值恢复 default', () => {
    const { result } = renderHook(() => useAppConfigStore());
    act(() => {
      result.current.setSetting('ui.theme', 'dark');
      result.current.setSetting('workbench.sidebarWidth', 350);
    });
    act(() => {
      result.current.resetAll();
    });
    const defaults = useAppConfigStore.getState().config.container;
    expect(result.current.getSetting('ui.theme')).toBe(defaults.ui.theme);
    expect(result.current.getSetting('workbench.sidebarWidth')).toBe(defaults.workbench.sidebarWidth);
  });

  it('happy: subscribeSetting("ui.theme", cb) 在 setSetting 后被调用', () => {
    const listener = vi.fn();
    const unsubscribe = useAppConfigStore.getState().subscribeSetting<string>(
      'ui.theme',
      listener
    );
    act(() => {
      useAppConfigStore.getState().setSetting('ui.theme', 'dark');
    });
    expect(listener).toHaveBeenCalledWith('dark');
    unsubscribe();
  });
});
