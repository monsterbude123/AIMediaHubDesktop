// src/shared/stores/__tests__/diagnosticStore.test.ts
// TDD: diagnosticStore — SH-CONFIG 约束, 问题管理, 连通性, persist

import { describe, it, expect, beforeEach } from 'vitest';
import { useDiagnosticStore, __resetDiagnosticStoreForTest } from '../diagnosticStore';
import type { SourceHealthMap } from '@shared/types/sourceHealth';

function makeIssue(overrides: Record<string, unknown> = {}) {
  return {
    id: 'issue-1',
    level: 'error' as const,
    source: 'api' as const,
    description: 'Test issue',
    timestamp: new Date().toISOString(),
    resolved: false,
    ...overrides,
  };
}

describe('diagnosticStore', () => {
  beforeEach(() => {
    __resetDiagnosticStoreForTest();
  });

  // ── 配置 SH-CONFIG 约束 ──

  it('setThresholdMs 正常值可设置', () => {
    useDiagnosticStore.getState().setThresholdMs(60000);
    expect(useDiagnosticStore.getState().sourceHealthThresholdMs).toBe(60000);
  });

  it('setThresholdMs 违反 SH-CONFIG-001 (checkInterval >= threshold) 抛错', () => {
    // threshold=5000ms, checkInterval=5000ms (默认), 不满足 checkInterval < threshold
    expect(() => {
      useDiagnosticStore.getState().setThresholdMs(5000);
    }).toThrow();
  });

  it('setThresholdMs NaN 抛错 (SH-CONFIG-002)', () => {
    expect(() => {
      useDiagnosticStore.getState().setThresholdMs(NaN);
    }).toThrow();
  });

  it('setThresholdMs 超出范围抛错', () => {
    expect(() => {
      useDiagnosticStore.getState().setThresholdMs(4000); // < 5000
    }).toThrow();
    expect(() => {
      useDiagnosticStore.getState().setThresholdMs(400000); // > 300000
    }).toThrow();
  });

  it('setCheckIntervalMs 正常值可设置', () => {
    // 需要先设 threshold 更大，满足 checkInterval < threshold
    useDiagnosticStore.getState().setThresholdMs(60000);
    useDiagnosticStore.getState().setCheckIntervalMs(10000);
    expect(useDiagnosticStore.getState().sourceHealthCheckIntervalMs).toBe(10000);
  });

  it('setCheckIntervalMs 违反约束抛错', () => {
    // 先解除 cooldown 约束: cooldown >= threshold
    useDiagnosticStore.getState().setDiagCooldownMs(120000);
    useDiagnosticStore.getState().setThresholdMs(100000);
    // thresholdMs / checkIntervalMs = 100000/60000 < 2 violates constraint
    expect(() => {
      useDiagnosticStore.getState().setCheckIntervalMs(60000);
    }).toThrow();
  });

  it('setDiagCooldownMs 违反 cooldown < threshold 抛错', () => {
    // cooldown must be >= threshold
    expect(() => {
      useDiagnosticStore.getState().setDiagCooldownMs(20000); // < 30000 default
    }).toThrow();
  });

  it('setDiagCooldownMs 正常值可设置', () => {
    useDiagnosticStore.getState().setDiagCooldownMs(120000);
    expect(useDiagnosticStore.getState().sourceHealthDiagCooldownMs).toBe(120000);
  });

  // ── persist 测试 ──

  it('默认值与 DEFAULT_SOURCE_HEALTH_CONFIG 一致', () => {
    const state = useDiagnosticStore.getState();
    expect(state.sourceHealthThresholdMs).toBe(30000);
    expect(state.sourceHealthCheckIntervalMs).toBe(5000);
    expect(state.sourceHealthDiagCooldownMs).toBe(60000);
  });

  it('persist partialize 仅含配置字段', () => {
    // 通过 Zustand persist 的 getOptions API 访问 partialize
    const state = useDiagnosticStore.getState();
    const persistApi = (
      useDiagnosticStore as unknown as {
        persist?: { getOptions?: () => { partialize?: (s: unknown) => unknown } };
      }
    ).persist;
    const partialized = persistApi?.getOptions?.().partialize?.(state);
    expect(partialized).toBeDefined();
    const p = partialized as Record<string, unknown>;
    expect(p.sourceHealthThresholdMs).toBeDefined();
    expect(p.sourceHealthCheckIntervalMs).toBeDefined();
    expect(p.sourceHealthDiagCooldownMs).toBeDefined();
    // 运行时态字段不参与持久化
    expect(p.issues).toBeUndefined();
    expect(p.connectivity).toBeUndefined();
  });

  // ── 问题管理 ──

  it('setIssues 设置问题列表', () => {
    const issues = [makeIssue(), makeIssue({ id: 'issue-2', level: 'warning' })];
    useDiagnosticStore.getState().setIssues(issues);
    expect(useDiagnosticStore.getState().issues).toHaveLength(2);
  });

  it('addIssue 头部插入', () => {
    useDiagnosticStore.getState().setIssues([makeIssue({ id: 'existing' })]);
    useDiagnosticStore.getState().addIssue(makeIssue({ id: 'new' }));
    const issues = useDiagnosticStore.getState().issues;
    expect(issues).toHaveLength(2);
    expect(issues[0].id).toBe('new');
  });

  it('selectIssue 设置选中', () => {
    useDiagnosticStore.getState().selectIssue('issue-1');
    expect(useDiagnosticStore.getState().selectedIssueId).toBe('issue-1');
    useDiagnosticStore.getState().selectIssue(null);
    expect(useDiagnosticStore.getState().selectedIssueId).toBeNull();
  });

  it('dismissIssue 移除问题并清除选中', () => {
    useDiagnosticStore.getState().setIssues([
      makeIssue({ id: 'issue-1' }),
      makeIssue({ id: 'issue-2' }),
    ]);
    useDiagnosticStore.getState().selectIssue('issue-1');
    useDiagnosticStore.getState().dismissIssue('issue-1');

    expect(useDiagnosticStore.getState().issues).toHaveLength(1);
    expect(useDiagnosticStore.getState().issues[0].id).toBe('issue-2');
    expect(useDiagnosticStore.getState().selectedIssueId).toBeNull();
  });

  it('clearResolved 清除已解决问题', () => {
    useDiagnosticStore.getState().setIssues([
      makeIssue({ id: 'issue-1', resolved: true }),
      makeIssue({ id: 'issue-2', resolved: false }),
      makeIssue({ id: 'issue-3', resolved: true }),
    ]);
    useDiagnosticStore.getState().clearResolved();
    expect(useDiagnosticStore.getState().issues).toHaveLength(1);
    expect(useDiagnosticStore.getState().issues[0].id).toBe('issue-2');
  });

  // ── 连通性 ──

  it('setConnectivity 设置连通性数据', () => {
    const data: SourceHealthMap = {
      axum: 'healthy',
      scanner: 'idle',
      db: 'healthy',
      asset: 'healthy',
      plugin: 'healthy',
      aigc: 'healthy',
      http: 'healthy',
      diagnostic: 'healthy',
      sse: 'healthy',
      workbench: 'healthy',
    };
    useDiagnosticStore.getState().setConnectivity(data);
    const state = useDiagnosticStore.getState();
    expect(state.connectivity.axum).toBe('healthy');
    expect(state.connectivity.scanner).toBe('idle');
    expect(state.connectivityCheckedAt).not.toBeNull();
    expect(state.connectivityError).toBeNull();
  });
});
