// src/shared/stores/diagnosticStore.ts
// Phase B: 诊断反馈 Zustand Store — 环形缓冲 + 去重 + 问题管理 + 源健康配置
//
// ponytail: Zustand persist, ringBuffer FIFO 20, dedupMap 50上限 3s窗口 | 触发条件: 诊断子系统扩展 | 添加日期: 2026-07-23

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { FeedbackIncident } from '@/support/feedback';
import type { DiagnosticIssue } from '@/types/diagnostic';
import type { SourceHealthMap } from '@shared/types/sourceHealth';
import {
  DEFAULT_SOURCE_HEALTH_CONFIG,
  validateSourceHealthConfig,
} from '@shared/types/sourceHealthConfig';

// ── 常量 ──

const RING_BUFFER_CAPACITY = 20;
const DEDUP_MAP_MAX = 50;
const DEDUP_WINDOW_MS = 3000;

// ── SH-CONFIG 约束 (tasks.md B1.7) ──

interface ShConfigErrors {
  messages: string[];
}

function validateShConfig(
  thresholdMs: number,
  checkIntervalMs: number,
  diagCooldownMs: number,
): ShConfigErrors {
  const errors: string[] = [];

  // SH-CONFIG-001: checkIntervalMs < thresholdMs
  if (checkIntervalMs >= thresholdMs) {
    errors.push(`SH-CONFIG-001: checkIntervalMs (${checkIntervalMs}ms) must be < thresholdMs (${thresholdMs}ms)`);
  }
  // SH-CONFIG-001: diagCooldownMs >= thresholdMs
  if (diagCooldownMs < thresholdMs) {
    errors.push(`SH-CONFIG-001: diagCooldownMs (${diagCooldownMs}ms) must be >= thresholdMs (${thresholdMs}ms)`);
  }
  // SH-CONFIG-001: thresholdMs / checkIntervalMs >= 2
  if (checkIntervalMs > 0 && thresholdMs / checkIntervalMs < 2) {
    errors.push(`SH-CONFIG-001: thresholdMs (${thresholdMs}ms) / checkIntervalMs (${checkIntervalMs}ms) must be >= 2`);
  }
  // SH-CONFIG-002: NaN / 负数 / 零值
  if (!Number.isFinite(thresholdMs) || thresholdMs <= 0) {
    errors.push(`SH-CONFIG-002: thresholdMs must be a positive finite number, got ${thresholdMs}`);
  }
  if (!Number.isFinite(checkIntervalMs) || checkIntervalMs <= 0) {
    errors.push(`SH-CONFIG-002: checkIntervalMs must be a positive finite number, got ${checkIntervalMs}`);
  }
  if (!Number.isFinite(diagCooldownMs) || diagCooldownMs <= 0) {
    errors.push(`SH-CONFIG-002: diagCooldownMs must be a positive finite number, got ${diagCooldownMs}`);
  }

  // 范围校验 (与 sourceHealthConfig.ts bounds 对齐)
  if (thresholdMs < 5000 || thresholdMs > 300000) {
    errors.push(`SH-CONFIG-002: thresholdMs out of range [5000, 300000], got ${thresholdMs}`);
  }
  if (checkIntervalMs < 1000 || checkIntervalMs > 30000) {
    errors.push(`SH-CONFIG-002: checkIntervalMs out of range [1000, 30000], got ${checkIntervalMs}`);
  }
  if (diagCooldownMs < 10000 || diagCooldownMs > 600000) {
    errors.push(`SH-CONFIG-002: diagCooldownMs out of range [10000, 600000], got ${diagCooldownMs}`);
  }

  return { messages: errors };
}

// ── Store 接口 ──

export interface DiagnosticState {
  // 反馈环形缓冲
  ringBuffer: FeedbackIncident[];
  dedupMap: Map<string, number>;

  // 诊断问题
  issues: DiagnosticIssue[];
  selectedIssueId: string | null;

  // 源健康配置
  sourceHealthThresholdMs: number;
  sourceHealthCheckIntervalMs: number;
  sourceHealthDiagCooldownMs: number;

  // 连通性数据
  connectivity: SourceHealthMap;
  connectivityCheckedAt: string | null;
  connectivityError: string | null;

  // Actions — 环形缓冲
  pushFeedbackEntry: (entry: FeedbackIncident) => void;
  isDup: (key: string) => boolean;
  gcDedupMap: () => void;

  // Actions — 配置
  setThresholdMs: (ms: number) => void;
  setCheckIntervalMs: (ms: number) => void;
  setDiagCooldownMs: (ms: number) => void;
  /** 批量设置全部 3 个值（仅校验最终组合，避免逐字段过渡状态被误拒绝） */
  setAllHealthConfig: (thresholdMs: number, checkIntervalMs: number, diagCooldownMs: number) => void;

  // Actions — 连通性
  setConnectivity: (data: SourceHealthMap) => void;

  // Actions — 问题
  addIssue: (issue: DiagnosticIssue) => void;
  setIssues: (issues: DiagnosticIssue[]) => void;
  selectIssue: (id: string | null) => void;
  dismissIssue: (id: string) => void;
  clearResolved: () => void;
}

// ── 去重 Map 持久化辅助 ──

function serializeMap(map: Map<string, number>): Record<string, number> {
  const obj: Record<string, number> = {};
  for (const [k, v] of map) {
    obj[k] = v;
  }
  return obj;
}

function deserializeMap(obj: unknown): Map<string, number> {
  const map = new Map<string, number>();
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj as Record<string, number>)) {
      if (typeof v === 'number') {
        map.set(k, v);
      }
    }
  }
  return map;
}

// ── Store 实现 ──

export const useDiagnosticStore = create<DiagnosticState>()(
  persist(
    (set, get) => ({
      ringBuffer: [],
      dedupMap: new Map(),
      issues: [],
      selectedIssueId: null,
      sourceHealthThresholdMs: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthThresholdMs,
      sourceHealthCheckIntervalMs: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthCheckIntervalMs,
      sourceHealthDiagCooldownMs: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthDiagCooldownMs,
      connectivity: {} as SourceHealthMap,
      connectivityCheckedAt: null,
      connectivityError: null,

      // ── 环形缓冲 ──

      pushFeedbackEntry: (entry: FeedbackIncident): void => {
        const { ringBuffer } = get();
        const next = [...ringBuffer, entry];
        // FIFO 淘汰
        if (next.length > RING_BUFFER_CAPACITY) {
          next.shift();
        }
        set({ ringBuffer: next });
      },

      isDup: (key: string): boolean => {
        const { dedupMap } = get();
        const lastTime = dedupMap.get(key);
        if (lastTime !== undefined && Date.now() - lastTime < DEDUP_WINDOW_MS) {
          return true;
        }
        // 标记当前时间
        const next = new Map(dedupMap);
        next.set(key, Date.now());
        // 上限保护
        if (next.size > DEDUP_MAP_MAX) {
          let oldestKey = '';
          let oldestTime = Infinity;
          for (const [k, t] of next) {
            if (t < oldestTime) {
              oldestTime = t;
              oldestKey = k;
            }
          }
          if (oldestKey) {
            next.delete(oldestKey);
          }
        }
        set({ dedupMap: next });
        return false;
      },

      gcDedupMap: (): void => {
        const { dedupMap } = get();
        const now = Date.now();
        const next = new Map(dedupMap);
        for (const [k, t] of next) {
          if (now - t > 5000) {
            next.delete(k);
          }
        }
        if (next.size !== dedupMap.size) {
          set({ dedupMap: next });
        }
      },

      // ── 配置（带 SH-CONFIG 约束校验）──

      setThresholdMs: (ms: number): void => {
        const state = get();
        const { messages } = validateShConfig(ms, state.sourceHealthCheckIntervalMs, state.sourceHealthDiagCooldownMs);
        if (messages.length > 0) {
          console.warn('[diagnosticStore] setThresholdMs rejected:', messages);
          throw new Error(messages.join('; '));
        }
        const validated = validateSourceHealthConfig({
          sourceHealthThresholdMs: ms,
          sourceHealthCheckIntervalMs: state.sourceHealthCheckIntervalMs,
          sourceHealthDiagCooldownMs: state.sourceHealthDiagCooldownMs,
        });
        if (!validated.ok) {
          throw new Error('SH-CONFIG-002: thresholdMs validation failed');
        }
        set({ sourceHealthThresholdMs: ms });
      },

      setCheckIntervalMs: (ms: number): void => {
        const state = get();
        const { messages } = validateShConfig(state.sourceHealthThresholdMs, ms, state.sourceHealthDiagCooldownMs);
        if (messages.length > 0) {
          console.warn('[diagnosticStore] setCheckIntervalMs rejected:', messages);
          throw new Error(messages.join('; '));
        }
        const validated = validateSourceHealthConfig({
          sourceHealthThresholdMs: state.sourceHealthThresholdMs,
          sourceHealthCheckIntervalMs: ms,
          sourceHealthDiagCooldownMs: state.sourceHealthDiagCooldownMs,
        });
        if (!validated.ok) {
          throw new Error('SH-CONFIG-002: checkIntervalMs validation failed');
        }
        set({ sourceHealthCheckIntervalMs: ms });
      },

      setDiagCooldownMs: (ms: number): void => {
        const state = get();
        const { messages } = validateShConfig(state.sourceHealthThresholdMs, state.sourceHealthCheckIntervalMs, ms);
        if (messages.length > 0) {
          console.warn('[diagnosticStore] setDiagCooldownMs rejected:', messages);
          throw new Error(messages.join('; '));
        }
        const validated = validateSourceHealthConfig({
          sourceHealthThresholdMs: state.sourceHealthThresholdMs,
          sourceHealthCheckIntervalMs: state.sourceHealthCheckIntervalMs,
          sourceHealthDiagCooldownMs: ms,
        });
        if (!validated.ok) {
          throw new Error('SH-CONFIG-002: diagCooldownMs validation failed');
        }
        set({ sourceHealthDiagCooldownMs: ms });
      },

      setAllHealthConfig: (thresholdMs: number, checkIntervalMs: number, diagCooldownMs: number): void => {
        // 仅校验最终组合（允许过渡状态）
        const { messages } = validateShConfig(thresholdMs, checkIntervalMs, diagCooldownMs);
        if (messages.length > 0) {
          console.warn('[diagnosticStore] setAllHealthConfig rejected:', messages);
          throw new Error(messages.join('; '));
        }
        const validated = validateSourceHealthConfig({
          sourceHealthThresholdMs: thresholdMs,
          sourceHealthCheckIntervalMs: checkIntervalMs,
          sourceHealthDiagCooldownMs: diagCooldownMs,
        });
        if (!validated.ok) {
          throw new Error('SH-CONFIG-002: setAllHealthConfig validation failed');
        }
        set({
          sourceHealthThresholdMs: thresholdMs,
          sourceHealthCheckIntervalMs: checkIntervalMs,
          sourceHealthDiagCooldownMs: diagCooldownMs,
        });
      },

      // ── 连通性 ──

      setConnectivity: (data: SourceHealthMap): void => {
        set({
          connectivity: data,
          connectivityCheckedAt: new Date().toISOString(),
          connectivityError: null,
        });
      },

      // ── 问题管理 ──

      addIssue: (issue: DiagnosticIssue): void => {
        set((state) => ({
          issues: [issue, ...state.issues],
        }));
      },

      setIssues: (issues: DiagnosticIssue[]): void => {
        set({ issues });
      },

      selectIssue: (id: string | null): void => {
        set({ selectedIssueId: id });
      },

      dismissIssue: (id: string): void => {
        set((state) => ({
          issues: state.issues.filter((i) => i.id !== id),
          selectedIssueId: state.selectedIssueId === id ? null : state.selectedIssueId,
        }));
      },

      clearResolved: (): void => {
        set((state) => ({
          issues: state.issues.filter((i) => !i.resolved),
        }));
      },
    }),
    {
      name: 'aigc-diagnostic-store-v1',
      storage: createJSONStorage(() => {
        try {
          return localStorage;
        } catch {
          // localStorage 不可用时降级内存
          return {
            getItem: () => null,
            setItem: () => {},
            removeItem: () => {},
          };
        }
      }),
      // 仅持久化配置字段（环形缓冲和问题列表不持久化）
      partialize: (state) => ({
        sourceHealthThresholdMs: state.sourceHealthThresholdMs,
        sourceHealthCheckIntervalMs: state.sourceHealthCheckIntervalMs,
        sourceHealthDiagCooldownMs: state.sourceHealthDiagCooldownMs,
      }),
      merge: (persisted, current) => {
        const persistedAny = persisted as Partial<DiagnosticState> | undefined;
        return {
          ...current,
          sourceHealthThresholdMs:
            persistedAny?.sourceHealthThresholdMs ?? current.sourceHealthThresholdMs,
          sourceHealthCheckIntervalMs:
            persistedAny?.sourceHealthCheckIntervalMs ?? current.sourceHealthCheckIntervalMs,
          sourceHealthDiagCooldownMs:
            persistedAny?.sourceHealthDiagCooldownMs ?? current.sourceHealthDiagCooldownMs,
        };
      },
    },
  ),
);

// ── 测试重置 ──

export function __resetDiagnosticStoreForTest(): void {
  useDiagnosticStore.setState({
    ringBuffer: [],
    dedupMap: new Map(),
    issues: [],
    selectedIssueId: null,
    sourceHealthThresholdMs: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthThresholdMs,
    sourceHealthCheckIntervalMs: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthCheckIntervalMs,
    sourceHealthDiagCooldownMs: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthDiagCooldownMs,
    connectivity: {} as SourceHealthMap,
    connectivityCheckedAt: null,
    connectivityError: null,
  });
}
