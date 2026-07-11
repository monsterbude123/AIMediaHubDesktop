// src/__tests__/integration/appConfig.persist.test.ts
// T29 — appConfigStore 持久化集成测试
// 验证:
//   1. setSetting 后刷新页面（重新构造 store），配置保持
//   2. storage 事件触发跨标签同步
//   3. resetAll 后 localStorage 同步更新

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from '@testing-library/react';

describe('appConfig.persist (Integration)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('setSetting 后立即写入 localStorage', async () => {
    const { useAppConfigStore, __resetAppConfigForTest } = await import('@/shared/stores/appConfigStore');
    __resetAppConfigForTest();

    act(() => {
      useAppConfigStore.getState().setSetting('ui.theme', 'dark');
    });

    const raw = localStorage.getItem('aigc-app-config-v1');
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    expect(parsed.state.config.container.ui.theme).toBe('dark');
  });

  it('setSetting("workbench.sidebarWidth", 350) 后 localStorage 含 350', async () => {
    const { useAppConfigStore, __resetAppConfigForTest } = await import('@/shared/stores/appConfigStore');
    __resetAppConfigForTest();

    act(() => {
      useAppConfigStore.getState().setSetting('workbench.sidebarWidth', 350);
    });

    const raw = localStorage.getItem('aigc-app-config-v1');
    const parsed = JSON.parse(raw!);
    expect(parsed.state.config.container.workbench.sidebarWidth).toBe(350);
  });

  it('resetAll 后 localStorage 恢复默认值', async () => {
    const { useAppConfigStore, __resetAppConfigForTest } = await import('@/shared/stores/appConfigStore');
    __resetAppConfigForTest();

    act(() => {
      useAppConfigStore.getState().setSetting('ui.theme', 'dark');
      useAppConfigStore.getState().setSetting('workbench.sidebarWidth', 350);
    });

    act(() => {
      useAppConfigStore.getState().resetAll();
    });

    const raw = localStorage.getItem('aigc-app-config-v1');
    const parsed = JSON.parse(raw!);
    expect(parsed.state.config.container.ui.theme).toBe('system');
    expect(parsed.state.config.container.workbench.sidebarWidth).toBe(260);
  });

  it('storage 事件 → 跨标签同步 store 状态', async () => {
    const mod1 = await import('@/shared/stores/appConfigStore');
    mod1.__resetAppConfigForTest();

    // 模拟另一标签页修改 localStorage 后派发 storage 事件
    const otherTabValue = JSON.stringify({
      state: {
        config: {
          container: {
            ui: { theme: 'dark', diagnosticModuleEnabled: true },
            workbench: { sidebarWidth: 350, bottomPanelHeight: 200, mobileBreakpoint: 768 },
            editor: { fontSize: 16 },
          },
        },
      },
      version: 0,
    });

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'aigc-app-config-v1',
          newValue: otherTabValue,
          oldValue: null,
          storageArea: localStorage,
        }),
      );
    });

    // 本 store 应已同步
    const theme = mod1.useAppConfigStore.getState().getSetting<string>('ui.theme');
    const width = mod1.useAppConfigStore.getState().getSetting<number>('workbench.sidebarWidth');
    const fontSize = mod1.useAppConfigStore.getState().getSetting<number>('editor.fontSize');

    expect(theme).toBe('dark');
    expect(width).toBe(350);
    expect(fontSize).toBe(16);
  });

  it('storage 事件：newValue 为空（清空 localStorage）→ 静默忽略', async () => {
    const mod1 = await import('@/shared/stores/appConfigStore');
    mod1.__resetAppConfigForTest();

    const originalTheme = mod1.useAppConfigStore.getState().getSetting<string>('ui.theme');

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'aigc-app-config-v1',
          newValue: null,
          oldValue: null,
          storageArea: localStorage,
        }),
      );
    });

    // 主题保持不变
    expect(mod1.useAppConfigStore.getState().getSetting<string>('ui.theme')).toBe(originalTheme);
  });

  it('storage 事件：JSON 解析失败 → 静默忽略', async () => {
    const mod1 = await import('@/shared/stores/appConfigStore');
    mod1.__resetAppConfigForTest();

    const originalTheme = mod1.useAppConfigStore.getState().getSetting<string>('ui.theme');

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'aigc-app-config-v1',
          newValue: 'invalid json {{{',
          oldValue: null,
          storageArea: localStorage,
        }),
      );
    });

    expect(mod1.useAppConfigStore.getState().getSetting<string>('ui.theme')).toBe(originalTheme);
  });

  it('storage 事件：key 不匹配 → 静默忽略', async () => {
    const mod1 = await import('@/shared/stores/appConfigStore');
    mod1.__resetAppConfigForTest();

    const originalTheme = mod1.useAppConfigStore.getState().getSetting<string>('ui.theme');

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'some-other-key',
          newValue: JSON.stringify({ state: { config: { container: { ui: { theme: 'dark' } } } } }),
          oldValue: null,
          storageArea: localStorage,
        }),
      );
    });

    expect(mod1.useAppConfigStore.getState().getSetting<string>('ui.theme')).toBe(originalTheme);
  });
});
