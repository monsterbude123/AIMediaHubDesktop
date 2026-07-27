// src/shared/stores/__tests__/settingsStore.test.ts
// 19-source-health-monitor: settingsStore 边界值校验测试 (T5.3 [TDD])
// 权威源: docs/specs/changes/19-source-health-monitor/contracts/validation-rules.md §1.2 + §2.3 R3
//
// 3 个测试场景:
//   - test_config_migrate_invalid_to_default (SH-CONFIG-001/002, INV-SHC-04)
//   - test_config_clamp_to_bounds (R3 边界，step 圆整)
//   - test_config_persists_across_reload (INV-SHC-03)
//
// 设计要点 (F3 修复):
// 1. 持久化已迁移到 /api/v1/config 后端（migration 012 system_settings 表）
// 2. 废弃 localStorage 持久化测试，改为 mock @shared/api/config 路径
// 3. 通过 mock apiGetConfig 模拟后端返回越界/合法/非 step 整数倍值
// 4. __resetAppConfigForTest 清理内存 store + subscribers

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from '@testing-library/react';
import { useAppConfigStore, __resetAppConfigForTest } from '../appConfigStore';
import { DEFAULT_SOURCE_HEALTH_CONFIG } from '@shared/types/sourceHealthConfig';
import { getConfig as apiGetConfig, setConfig as apiSetConfig } from '@shared/api/config';

vi.mock('@shared/api/config', () => ({
  getConfig: vi.fn(),
  setConfig: vi.fn(),
  deleteConfig: vi.fn(),
  bulkSetConfig: vi.fn(),
}));

const mockedApiGetConfig = vi.mocked(apiGetConfig);
const mockedApiSetConfig = vi.mocked(apiSetConfig);

describe('settingsStore (19-source-health-monitor diagnostic config)', () => {
  beforeEach(() => {
    // 重置 mock
    mockedApiGetConfig.mockReset();
    mockedApiSetConfig.mockReset();
    mockedApiSetConfig.mockResolvedValue({ key: '', value: '', updated_at: '' });

    // 清理：内存 store
    __resetAppConfigForTest();
  });

  afterEach(() => {
    // 清理副作用
    __resetAppConfigForTest();
  });

  // ── 测试 1: migrate 越界/NaN/负数 → 整体降级为 DEFAULT (SH-CONFIG-001/002, INV-SHC-04) ──

  it('test_config_migrate_invalid_to_default: API 返回越界/NaN/负数 → migrate 降级为 DEFAULT', async () => {
    // 1. Mock API 返回越界值 + NaN（字符串）+ 负数
    mockedApiGetConfig.mockImplementation(async (key: string) => {
      if (key === 'diagnostic.sourceHealthThresholdMs') {
        // 999999 > max 300000
        return { key, value: JSON.stringify(999999), updated_at: '' };
      }
      if (key === 'diagnostic.sourceHealthCheckIntervalMs') {
        // 'not-a-number' → Number() = NaN
        return { key, value: JSON.stringify('not-a-number'), updated_at: '' };
      }
      if (key === 'diagnostic.sourceHealthDiagCooldownMs') {
        // -100 < min 10000
        return { key, value: JSON.stringify(-100), updated_at: '' };
      }
      // 其他 key: 404
      throw new Error('not found');
    });

    // 2. 触发 reloadFromApi 重新加载
    await act(async () => {
      await useAppConfigStore.getState().reloadFromApi();
    });

    // 3. 验证 diagnostic 字段已整体降级为 DEFAULT（任一字段无效即整体降级）
    const diagnostic = useAppConfigStore.getState().config.container.diagnostic;
    expect(diagnostic).toEqual(DEFAULT_SOURCE_HEALTH_CONFIG);
  });

  // ── 测试 2: 字段在范围内但非 step 整数倍 → step 圆整 (R3 边界) ──

  it('test_config_clamp_to_bounds: API 返回范围内但非 step 整数倍 → 圆整到最近 step', async () => {
    // 1. Mock API 返回非 step 整数倍值
    // threshold: 23456 → 25000 (round 23456/5000=4.69 → 5*5000=25000)
    // checkInterval: 7500 → 8000 (round 7500/1000=7.5 → 8*1000=8000)
    // cooldown: 55555 → 60000 (round 55555/10000=5.5555 → 6*10000=60000)
    mockedApiGetConfig.mockImplementation(async (key: string) => {
      if (key === 'diagnostic.sourceHealthThresholdMs') {
        return { key, value: JSON.stringify(23456), updated_at: '' };
      }
      if (key === 'diagnostic.sourceHealthCheckIntervalMs') {
        return { key, value: JSON.stringify(7500), updated_at: '' };
      }
      if (key === 'diagnostic.sourceHealthDiagCooldownMs') {
        return { key, value: JSON.stringify(55555), updated_at: '' };
      }
      throw new Error('not found');
    });

    // 2. 触发 reloadFromApi 重新加载
    await act(async () => {
      await useAppConfigStore.getState().reloadFromApi();
    });

    // 3. 验证 step 圆整生效
    const diagnostic = useAppConfigStore.getState().config.container.diagnostic;
    expect(diagnostic.sourceHealthThresholdMs).toBe(25000);
    expect(diagnostic.sourceHealthCheckIntervalMs).toBe(8000);
    expect(diagnostic.sourceHealthDiagCooldownMs).toBe(60000);
  });

  // ── 测试 3: 持久化跨重载保留 (INV-SHC-03) ──

  it('test_config_persists_across_reload: API 首次返回 60000 → store 读到 60000', async () => {
    // 1. Mock API 首次返回 60000（合法，5000 step 整数倍）
    mockedApiGetConfig.mockImplementation(async (key: string) => {
      if (key === 'diagnostic.sourceHealthThresholdMs') {
        return { key, value: JSON.stringify(60000), updated_at: '' };
      }
      throw new Error('not found');
    });

    // 2. 触发 reloadFromApi
    await act(async () => {
      await useAppConfigStore.getState().reloadFromApi();
    });

    // 3. 验证 store 读到 60000（INV-SHC-03：跨重载保留）
    expect(useAppConfigStore.getState().getSetting<number>('diagnostic.sourceHealthThresholdMs')).toBe(60000);
  });
});
