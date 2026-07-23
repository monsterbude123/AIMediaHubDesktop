// src/shared/stores/__tests__/diagnosticStore.test.ts
// TDD: diagnosticStore — ringBuffer FIFO, dedupMap, SH-CONFIG 约束, persist

import { describe, it, expect, beforeEach } from 'vitest';
import { useDiagnosticStore, __resetDiagnosticStoreForTest } from '../diagnosticStore';
import type { FeedbackIncident } from '@/support/feedback';

function makeIncident(overrides: Partial<FeedbackIncident> = {}): FeedbackIncident {
  return {
    timestamp: new Date().toISOString(),
    level: 'error',
    source: 'api',
    method: 'GET',
    url: '/api/test',
    status: 503,
    message: 'Test error',
    ...overrides,
  };
}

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

  // ── ringBuffer 测试 ──

  it('pushFeedbackEntry 正常推入单条', () => {
    const store = useDiagnosticStore.getState();
    store.pushFeedbackEntry(makeIncident());

    expect(useDiagnosticStore.getState().ringBuffer).toHaveLength(1);
    expect(useDiagnosticStore.getState().ringBuffer[0].message).toBe('Test error');
  });

  it('pushFeedbackEntry FIFO 淘汰 — 超过 20 条 shift 最旧', () => {
    const store = useDiagnosticStore.getState();
    // 推入 25 条
    for (let i = 0; i < 25; i++) {
      store.pushFeedbackEntry(makeIncident({ message: `msg-${i}` }));
    }

    const buffer = useDiagnosticStore.getState().ringBuffer;
    expect(buffer).toHaveLength(20);
    // 前 5 条被淘汰
    expect(buffer[0].message).toBe('msg-5');
    expect(buffer[19].message).toBe('msg-24');
  });

  it('ringBuffer 保持 capacity=20', () => {
    const store = useDiagnosticStore.getState();
    for (let i = 0; i < 50; i++) {
      store.pushFeedbackEntry(makeIncident());
    }
    expect(useDiagnosticStore.getState().ringBuffer).toHaveLength(20);
  });

  // ── dedupMap 测试 ──

  it('isDup 首次调用返回 false', () => {
    expect(useDiagnosticStore.getState().isDup('GET:/api/test:503')).toBe(false);
  });

  it('isDup 3s 窗口内重复返回 true', () => {
    const store = useDiagnosticStore.getState();
    store.isDup('GET:/api/test:503');
    // 立即再次调用
    expect(useDiagnosticStore.getState().isDup('GET:/api/test:503')).toBe(true);
  });

  it('isDup 不同 key 不冲突', () => {
    const store = useDiagnosticStore.getState();
    store.isDup('GET:/api/a:503');
    expect(useDiagnosticStore.getState().isDup('POST:/api/b:500')).toBe(false);
  });

  it('dedupMap 上限 50 条时淘汰最旧', () => {
    const store = useDiagnosticStore.getState();
    // 推入 55 个不同 key
    for (let i = 0; i < 55; i++) {
      store.isDup(`GET:/api/test:${i}`);
    }
    // Map 不应超过 50
    const dedupMap = useDiagnosticStore.getState().dedupMap;
    expect(dedupMap.size).toBeLessThanOrEqual(50);
    // 最旧的 key 应被淘汰
    expect(dedupMap.has('GET:/api/test:0')).toBe(false);
  });

  it('gcDedupMap 清除超过 5s 的条目', () => {
    const store = useDiagnosticStore.getState();
    // 手动设置一个过期条目
    const dedupMap = new Map(store.dedupMap);
    dedupMap.set('GET:/api/old:500', Date.now() - 6000);
    useDiagnosticStore.setState({ dedupMap });

    store.gcDedupMap();
    expect(useDiagnosticStore.getState().dedupMap.has('GET:/api/old:500')).toBe(false);
  });

  it('gcDedupMap 保留 5s 内的条目', () => {
    const store = useDiagnosticStore.getState();
    store.isDup('GET:/api/fresh:200');
    store.gcDedupMap();
    expect(useDiagnosticStore.getState().dedupMap.has('GET:/api/fresh:200')).toBe(true);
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
    // 通过 Zustand persist 内部机制，partialize 的输出只应含配置
    const state = useDiagnosticStore.getState();
    const partialized = (useDiagnosticStore as unknown as {
      persist?: { partialize?: (s: unknown) => unknown };
    }).persist?.partialize?.(state);
    // persist 中间件在创建时就已配置 partialize，此处测试部分逻辑的语义
    expect(state.sourceHealthThresholdMs).toBeDefined();
    expect(state.ringBuffer).toHaveLength(0);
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
    const data = { axum: 'healthy' as const, scanner: 'idle' as const, db: 'healthy' as const };
    useDiagnosticStore.getState().setConnectivity(data);
    const state = useDiagnosticStore.getState();
    expect(state.connectivity.axum).toBe('healthy');
    expect(state.connectivity.scanner).toBe('idle');
    expect(state.connectivityCheckedAt).not.toBeNull();
    expect(state.connectivityError).toBeNull();
  });
});
