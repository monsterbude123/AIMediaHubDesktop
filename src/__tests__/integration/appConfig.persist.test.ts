// src/__tests__/integration/appConfig.persist.test.ts
// T29 — appConfigStore 持久化集成测试
// 验证:
//   1. setSetting 后 API 收到 PUT 请求（不再是 localStorage 写入）
//   2. storage 事件触发跨标签同步（通过 @shared/api/config 重新读取）
//   3. resetAll 后所有 key 通过 API 恢复默认值
//
// F3 修复: 持久化已从 localStorage 迁移到 /api/v1/config 后端
//   - 废弃 STORAGE_KEY = 'aigc-app-config-v1'
//   - 改为 mock @shared/api/config 路径
//   - 跨标签页同步的 storage 事件 key 改为 'settings:broadcast'（SettingsBroadcastPayload 格式）

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from '@testing-library/react';
import { getConfig as apiGetConfig, setConfig as apiSetConfig } from '@shared/api/config';

vi.mock('@shared/api/config', () => ({
  getConfig: vi.fn(),
  setConfig: vi.fn(),
  deleteConfig: vi.fn(),
  bulkSetConfig: vi.fn(),
}));

const mockedApiGetConfig = vi.mocked(apiGetConfig);
const mockedApiSetConfig = vi.mocked(apiSetConfig);

const SYNC_STORAGE_KEY = 'settings:broadcast';

describe('appConfig.persist (Integration)', () => {
  beforeEach(() => {
    // 重置 mock：默认 API 成功
    mockedApiGetConfig.mockReset();
    mockedApiSetConfig.mockReset();
    mockedApiSetConfig.mockResolvedValue({ key: '', value: '', updated_at: '' });
    mockedApiGetConfig.mockRejectedValue(new Error('not found'));
  });

  afterEach(() => {
    // 无需清理 localStorage（不再用 localStorage 持久化）
  });

  it('setSetting("ui.theme", "dark") 后 API 收到 PUT 请求（带 JSON 序列化值）', async () => {
    const { useAppConfigStore, __resetAppConfigForTest } = await import('@/shared/stores/appConfigStore');
    __resetAppConfigForTest();

    await act(async () => {
      useAppConfigStore.getState().setSetting('ui.theme', 'dark');
      // 等待 microtask
      await Promise.resolve();
      await Promise.resolve();
    });

    // 验证 API 被调用（而非 localStorage）
    expect(mockedApiSetConfig).toHaveBeenCalledWith('ui.theme', JSON.stringify('dark'));
  });

  it('setSetting("workbench.sidebarWidth", 350) 后 API 收到 PUT 请求', async () => {
    const { useAppConfigStore, __resetAppConfigForTest } = await import('@/shared/stores/appConfigStore');
    __resetAppConfigForTest();

    await act(async () => {
      useAppConfigStore.getState().setSetting('workbench.sidebarWidth', 350);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockedApiSetConfig).toHaveBeenCalledWith('workbench.sidebarWidth', JSON.stringify(350));
  });

  it('resetAll 后 API 收到所有 PERSISTED_KEYS 的 PUT 请求（默认值）', async () => {
    const { useAppConfigStore, __resetAppConfigForTest } = await import('@/shared/stores/appConfigStore');
    __resetAppConfigForTest();

    await act(async () => {
      await useAppConfigStore.getState().resetAll();
    });

    // 验证所有持久化 key 都被 PUT 默认值
    const calls = mockedApiSetConfig.mock.calls;
    expect(calls.length).toBeGreaterThanOrEqual(9); // PERSISTED_KEYS 数量

    // 验证 ui.theme 被重置为 'system'
    const themeCall = calls.find((c) => c[0] === 'ui.theme');
    expect(themeCall).toBeDefined();
    expect(themeCall![1]).toBe(JSON.stringify('system'));
  });

  it('storage 事件（SettingsBroadcastPayload 合法）→ 触发 reloadFromApi', async () => {
    const { useAppConfigStore, __resetAppConfigForTest } = await import('@/shared/stores/appConfigStore');
    __resetAppConfigForTest();

    // 1. 模拟另一标签页写入 localStorage 广播信号
    const broadcastPayload = {
      changedKey: 'ui.theme',
      newValue: JSON.stringify('dark'),
      operation: 'set' as const,
      timestamp: new Date().toISOString(),
    };

    // 2. Mock API 在 reloadFromApi 时返回 dark
    mockedApiGetConfig.mockImplementation(async (key: string) => {
      if (key === 'ui.theme') {
        return { key, value: JSON.stringify('dark'), updated_at: '' };
      }
      throw new Error('not found');
    });

    // 3. 派发 storage 事件
    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: SYNC_STORAGE_KEY,
          newValue: JSON.stringify(broadcastPayload),
          oldValue: null,
          storageArea: localStorage,
        }),
      );
      // 等待 reloadFromApi 的 microtask
      await Promise.resolve();
      await Promise.resolve();
    });

    // 4. 验证 reloadFromApi 被触发，store 同步到 dark
    const theme = useAppConfigStore.getState().getSetting<string>('ui.theme');
    expect(theme).toBe('dark');
  });

  it('storage 事件：newValue 为 null（清空 localStorage）→ 静默忽略', async () => {
    const { useAppConfigStore, __resetAppConfigForTest } = await import('@/shared/stores/appConfigStore');
    __resetAppConfigForTest();

    const originalTheme = useAppConfigStore.getState().getSetting<string>('ui.theme');

    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: SYNC_STORAGE_KEY,
          newValue: null,
          oldValue: null,
          storageArea: localStorage,
        }),
      );
    });

    // 主题保持不变
    expect(useAppConfigStore.getState().getSetting<string>('ui.theme')).toBe(originalTheme);
  });

  it('storage 事件：JSON 解析失败 → 静默忽略', async () => {
    const { useAppConfigStore, __resetAppConfigForTest } = await import('@/shared/stores/appConfigStore');
    __resetAppConfigForTest();

    const originalTheme = useAppConfigStore.getState().getSetting<string>('ui.theme');

    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: SYNC_STORAGE_KEY,
          newValue: 'invalid json {{{',
          oldValue: null,
          storageArea: localStorage,
        }),
      );
    });

    expect(useAppConfigStore.getState().getSetting<string>('ui.theme')).toBe(originalTheme);
  });

  it('storage 事件：key 不匹配 → 静默忽略', async () => {
    const { useAppConfigStore, __resetAppConfigForTest } = await import('@/shared/stores/appConfigStore');
    __resetAppConfigForTest();

    const originalTheme = useAppConfigStore.getState().getSetting<string>('ui.theme');

    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'some-other-key',
          newValue: JSON.stringify({ changedKey: 'ui.theme', newValue: '"dark"', operation: 'set', timestamp: '2026-01-01' }),
          oldValue: null,
          storageArea: localStorage,
        }),
      );
    });

    expect(useAppConfigStore.getState().getSetting<string>('ui.theme')).toBe(originalTheme);
  });

  it('storage 事件：payload 缺字段 → 静默忽略', async () => {
    const { useAppConfigStore, __resetAppConfigForTest } = await import('@/shared/stores/appConfigStore');
    __resetAppConfigForTest();

    const originalTheme = useAppConfigStore.getState().getSetting<string>('ui.theme');

    // 缺 timestamp 和 operation 字段
    const incompletePayload = {
      changedKey: 'ui.theme',
      newValue: '"dark"',
    };

    await act(async () => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: SYNC_STORAGE_KEY,
          newValue: JSON.stringify(incompletePayload),
          oldValue: null,
          storageArea: localStorage,
        }),
      );
    });

    expect(useAppConfigStore.getState().getSetting<string>('ui.theme')).toBe(originalTheme);
  });

  // ── D13: setSetting API 成功后向 localStorage 写入 broadcast payload (commit 481cf12) ──

  it('D13: setSetting API 成功 → localStorage settings:broadcast 写入 {changedKey, newValue, operation:"set", timestamp} payload', async () => {
    const { useAppConfigStore, __resetAppConfigForTest } = await import('@/shared/stores/appConfigStore');
    __resetAppConfigForTest();

    // 清除 localStorage 的广播信号残留
    localStorage.removeItem(SYNC_STORAGE_KEY);

    // 捕获 timestamp 范围
    const beforeTs = Date.now();

    await act(async () => {
      useAppConfigStore.getState().setSetting('ui.theme', 'dark');
      // 等待 setSetting 的 microtask 完成（写入 broadcast 在 .then 内）
      await Promise.resolve();
      await Promise.resolve();
    });

    // 验证 localStorage 中出现 settings:broadcast
    const raw = localStorage.getItem(SYNC_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const payload = JSON.parse(raw!);

    // 验证字段
    expect(payload.changedKey).toBe('ui.theme');
    expect(payload.newValue).toBe(JSON.stringify('dark'));
    expect(payload.operation).toBe('set');
    expect(typeof payload.timestamp).toBe('string');
    // timestamp 是 ISO 格式
    const parsedTs = new Date(payload.timestamp).getTime();
    expect(Number.isFinite(parsedTs)).toBe(true);
    expect(parsedTs).toBeGreaterThanOrEqual(beforeTs);

    // 清理
    localStorage.removeItem(SYNC_STORAGE_KEY);
  });
});
