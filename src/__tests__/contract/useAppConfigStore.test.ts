import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAppConfigStore } from '@/shared/stores/appConfigStore';
import { getConfig as apiGetConfig, setConfig as apiSetConfig } from '@shared/api/config';

vi.mock('@shared/api/config', () => ({
  getConfig: vi.fn(),
  setConfig: vi.fn(),
  deleteConfig: vi.fn(),
  bulkSetConfig: vi.fn(),
}));

const mockedApiGetConfig = vi.mocked(apiGetConfig);
const mockedApiSetConfig = vi.mocked(apiSetConfig);

describe('useAppConfigStore (Contract)', () => {
  beforeEach(async () => {
    mockedApiGetConfig.mockReset();
    mockedApiSetConfig.mockReset();
    // 默认 mock：setConfig resolve，getConfig 404
    mockedApiSetConfig.mockResolvedValue({ key: '', value: '', updated_at: '' });
    mockedApiGetConfig.mockRejectedValue(new Error('not found'));

    await act(async () => {
      await useAppConfigStore.getState().resetAll();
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

  it('happy: setSetting("ui.theme", "dark") 后 getSetting 返回 "dark"', async () => {
    const { result } = renderHook(() => useAppConfigStore());
    await act(async () => {
      result.current.setSetting('ui.theme', 'dark');
      // 等待 microtask 完成（setSetting 是同步触发，notify 在 .then 中）
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(result.current.getSetting<string>('ui.theme')).toBe('dark');
  });

  it('error: setSetting("ui.theme", "invalid") 抛出 E_CONFIG_THEME_INVALID', () => {
    const { result } = renderHook(() => useAppConfigStore());
    expect(() => result.current.setSetting('ui.theme', 'invalid'))
      .toThrow(/E_CONFIG_THEME_INVALID/);
  });

  it('happy: resetAll() 后所有值恢复 default (F5 async)', async () => {
    const { result } = renderHook(() => useAppConfigStore());
    await act(async () => {
      result.current.setSetting('ui.theme', 'dark');
      result.current.setSetting('workbench.sidebarWidth', 350);
      // 等待 setSetting 的 microtask 完成
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      await result.current.resetAll();
    });
    const defaults = useAppConfigStore.getState().config.container;
    expect(result.current.getSetting('ui.theme')).toBe(defaults.ui.theme);
    expect(result.current.getSetting('workbench.sidebarWidth')).toBe(defaults.workbench.sidebarWidth);
  });

  it('happy: subscribeSetting("ui.theme", cb) 在 setSetting API 成功后被调用 (F5 修复)', async () => {
    const listener = vi.fn();
    const unsubscribe = useAppConfigStore.getState().subscribeSetting<string>(
      'ui.theme',
      listener
    );
    await act(async () => {
      useAppConfigStore.getState().setSetting('ui.theme', 'dark');
      // 等待 .then microtask
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(listener).toHaveBeenCalledWith('dark');
    unsubscribe();
  });

  // ── F5 修复: 乐观更新 API 失败回滚 ──

  it('F5: setSetting API reject → 回滚到 previousValue + subscriber 收到 previousValue', async () => {
    // 1. 确认初始值是 'system'（默认值）
    expect(useAppConfigStore.getState().getSetting<string>('ui.theme')).toBe('system');

    // 2. 设置 listener
    const listener = vi.fn();
    const unsubscribe = useAppConfigStore.getState().subscribeSetting<string>(
      'ui.theme',
      listener
    );

    // 3. mock apiSetConfig reject（模拟 API 失败）
    mockedApiSetConfig.mockRejectedValueOnce(new Error('API 500 internal error'));

    // 4. 触发 setSetting
    await act(async () => {
      useAppConfigStore.getState().setSetting('ui.theme', 'dark');
      // 等待 .catch microtask
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    // 5. 验证回滚到 'system'（previousValue）
    expect(useAppConfigStore.getState().getSetting<string>('ui.theme')).toBe('system');

    // 6. 验证 subscriber 只收到 'system'（回滚后的值），不收到 'dark'
    //    因为 notify 已移至 .then/.catch 内部，reject 时不通知 dark
    const calls = listener.mock.calls.map((c) => c[0]);
    expect(calls).not.toContain('dark');
    expect(calls).toContain('system');

    unsubscribe();
  });
});
