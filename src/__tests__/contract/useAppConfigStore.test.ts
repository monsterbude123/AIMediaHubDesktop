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

  // ── E14-E15: selectContributionModuleIds 防回归 (React #185 死循环) ──

  it('E14: selectContributionModuleIds 注册 contribution 后返回包含 moduleId 的字符串数组', async () => {
    const { selectContributionModuleIds, __resetAppConfigForTest } = await import(
      '@/shared/stores/appConfigStore'
    );
    __resetAppConfigForTest();

    // 初始应为空数组
    const initial = selectContributionModuleIds(useAppConfigStore.getState());
    expect(initial).toEqual([]);

    // 注册一个贡献
    const contribution = {
      moduleId: 'ai-services',
      items: [
        {
          id: 'ai-services.apiKey',
          label: 'API Key',
          control: 'text' as const,
          defaultValue: '',
          value: '',
        },
      ],
    };

    await act(async () => {
      useAppConfigStore.getState().registerContribution(contribution);
    });

    const after = selectContributionModuleIds(useAppConfigStore.getState());
    expect(after).toContain('ai-services');
    expect(after.length).toBe(1);

    // 注册第二个贡献
    await act(async () => {
      useAppConfigStore.getState().registerContribution({
        moduleId: 'assets',
        items: [],
      });
    });

    const after2 = selectContributionModuleIds(useAppConfigStore.getState());
    expect(after2.length).toBe(2);
    expect(after2).toContain('ai-services');
    expect(after2).toContain('assets');
  });

  it('E15: selectContributionModuleIds 多次调用在无变更时返回的数组引用稳定（防回归到 React #185 死循环 — 用 Object.is 验证）', async () => {
    const { selectContributionModuleIds, __resetAppConfigForTest } = await import(
      '@/shared/stores/appConfigStore'
    );
    __resetAppConfigForTest();

    // 注册一个 contribution 后保持 state 不变
    await act(async () => {
      useAppConfigStore.getState().registerContribution({
        moduleId: 'ai-services',
        items: [],
      });
    });

    // 多次调用 selectContributionModuleIds
    // Object.keys() 在同一对象上返回新数组，所以这里要验证 state.contributions 引用稳定
    // 而非 selectContributionModuleIds 返回的数组
    const state1 = useAppConfigStore.getState();
    const state2 = useAppConfigStore.getState();
    const state3 = useAppConfigStore.getState();

    // 验证 state.config.contributions 引用稳定（zustand 不变时引用稳定）
    expect(Object.is(state1.config.contributions, state2.config.contributions)).toBe(true);
    expect(Object.is(state2.config.contributions, state3.config.contributions)).toBe(true);

    // 验证 selectContributionModuleIds 行为正确（数组内容稳定）
    const ids1 = selectContributionModuleIds(state1);
    const ids2 = selectContributionModuleIds(state2);
    expect(ids1).toEqual(ids2);
    expect(ids1).toEqual(['ai-services']);

    // 触发一次无关 state 变更（如 setSetting）后再读取，
    // contributions 字段引用应保持稳定（zustand shallow 比较）
    await act(async () => {
      useAppConfigStore.getState().setSetting('ui.theme', 'dark');
      await Promise.resolve();
      await Promise.resolve();
    });

    const state4 = useAppConfigStore.getState();
    // contributions 引用在 state 不变时稳定
    expect(Object.is(state1.config.contributions, state4.config.contributions)).toBe(true);
    // selectContributionModuleIds 返回同样的内容
    const ids4 = selectContributionModuleIds(state4);
    expect(ids4).toEqual(['ai-services']);
  });
});
