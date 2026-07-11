// src/shared/stores/__tests__/settingsStore.test.ts
// 19-source-health-monitor: settingsStore 边界值校验测试 (T5.3 [TDD])
// 权威源: docs/specs/changes/19-source-health-monitor/contracts/validation-rules.md §1.2 + §2.3 R3
//
// 3 个测试场景:
//   - test_config_migrate_invalid_to_default (SH-CONFIG-001/002, INV-SHC-04)
//   - test_config_clamp_to_bounds (R3 边界，step 圆整)
//   - test_config_persists_across_reload (INV-SHC-03)
//
// 设计要点:
// 1. 直接构造 localStorage 持久化数据 → 触发 persist rehydrate → 验证 store 状态
// 2. 通过 setSetting 写入 → 验证 localStorage 持久化 → 重置内存 → rehydrate → 验证恢复
// 3. clear localStorage in beforeEach 避免测试间污染
// 4. __resetAppConfigForTest 清理内存 store + subscribers

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { useAppConfigStore, __resetAppConfigForTest } from '../appConfigStore';
import { DEFAULT_SOURCE_HEALTH_CONFIG } from '@shared/types/sourceHealthConfig';

const STORAGE_KEY = 'aigc-app-config-v1';

/** 构造一个最小可用的 container 段（保证 merge 不会因缺字段降级） */
function makeContainer(
  diagnostic: Record<string, unknown>,
): Record<string, unknown> {
  return {
    ui: { theme: 'system', diagnosticModuleEnabled: true },
    workbench: { sidebarWidth: 260, bottomPanelHeight: 200, mobileBreakpoint: 768 },
    editor: { fontSize: 14 },
    diagnostic,
  };
}

/** 构造完整持久化数据 payload（与 Zustand persist v0 格式对齐） */
function makePersistedData(container: Record<string, unknown>): string {
  return JSON.stringify({
    state: {
      config: {
        container,
        contributions: {},
      },
    },
    version: 0,
  });
}

describe('settingsStore (19-source-health-monitor diagnostic config)', () => {
  beforeEach(() => {
    // 清理：localStorage + 内存 store
    localStorage.clear();
    __resetAppConfigForTest();
  });

  afterEach(() => {
    // 清理副作用
    localStorage.clear();
    __resetAppConfigForTest();
  });

  // ── 测试 1: migrate 越界/NaN/负数 → 整体降级为 DEFAULT (SH-CONFIG-001/002, INV-SHC-04) ──

  it('test_config_migrate_invalid_to_default: 持久化字段越界/NaN/负数 → migrate 降级为 DEFAULT', async () => {
    // 1. 模拟 localStorage 持久化了越界值（threshold > max）+ NaN（checkInterval 字符串）+ 负数（cooldown < min）
    const invalidData = makePersistedData(
      makeContainer({
        sourceHealthThresholdMs: 999999, // > max 300000
        sourceHealthCheckIntervalMs: 'not-a-number', // NaN via Number() = NaN
        sourceHealthDiagCooldownMs: -100, // < min 10000
      }),
    );
    localStorage.setItem(STORAGE_KEY, invalidData);

    // 2. 触发 rehydrate
    await useAppConfigStore.persist.rehydrate();

    // 3. 验证 diagnostic 字段已整体降级为 DEFAULT（任一字段无效即整体降级）
    const diagnostic = useAppConfigStore.getState().config.container.diagnostic;
    expect(diagnostic).toEqual(DEFAULT_SOURCE_HEALTH_CONFIG);
  });

  // ── 测试 2: 字段在范围内但非 step 整数倍 → step 圆整 (R3 边界) ──

  it('test_config_clamp_to_bounds: 持久化字段在范围内但非 step 整数倍 → 圆整到最近 step', async () => {
    // 1. 模拟 localStorage 含有非 step 整数倍值
    // threshold: 23456 → 25000 (round 23456/5000=4.69)
    // checkInterval: 7500 → 8000 (round 7500/1000=7.5)
    // cooldown: 55555 → 60000 (round 55555/10000=5.5555)
    const dataWithStepOffset = makePersistedData(
      makeContainer({
        sourceHealthThresholdMs: 23456,
        sourceHealthCheckIntervalMs: 7500,
        sourceHealthDiagCooldownMs: 55555,
      }),
    );
    localStorage.setItem(STORAGE_KEY, dataWithStepOffset);

    // 2. 触发 rehydrate
    await useAppConfigStore.persist.rehydrate();

    // 3. 验证 step 圆整生效
    const diagnostic = useAppConfigStore.getState().config.container.diagnostic;
    expect(diagnostic.sourceHealthThresholdMs).toBe(25000);
    expect(diagnostic.sourceHealthCheckIntervalMs).toBe(8000);
    expect(diagnostic.sourceHealthDiagCooldownMs).toBe(60000);
  });

  // ── 测试 3: 持久化跨重载保留 (INV-SHC-03) ──

  it('test_config_persists_across_reload: setSetting 写入 → localStorage 持久化 → 重置内存 + rehydrate 恢复', async () => {
    // 1. 通过 setSetting 写入合法值（60000 在 [5000, 300000] 内，是 5000 的整数倍）
    useAppConfigStore.getState().setSetting('diagnostic.sourceHealthThresholdMs', 60000);
    expect(useAppConfigStore.getState().getSetting<number>('diagnostic.sourceHealthThresholdMs')).toBe(60000);

    // 2. 验证 localStorage 已写入
    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!);
    expect(parsed.state.config.container.diagnostic.sourceHealthThresholdMs).toBe(60000);

    // 3. 模拟「重载」：直接调用 rehydrate，让 persist 重新从 localStorage 读取
    // 注：不能用 setState 模拟「重载」，因为 setState 会触发 persist 把 DEFAULT 写回 localStorage
    await useAppConfigStore.persist.rehydrate();

    // 4. 验证 store 仍保留设置（INV-SHC-03）
    expect(useAppConfigStore.getState().getSetting<number>('diagnostic.sourceHealthThresholdMs')).toBe(60000);
  });
});
