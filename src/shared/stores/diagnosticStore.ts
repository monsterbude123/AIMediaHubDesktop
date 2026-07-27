// src/shared/stores/diagnosticStore.ts
// 诊断 Zustand Store — 问题管理 + 源健康配置 + 连通性数据
//
// 单一来源: 反馈环形缓冲/去重由 `src/support/feedback.ts` 模块级 state 维护
// 权威源: docs/specs/changes/00-03-diagnostic/contracts/store-contracts.md

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { DiagnosticIssue } from '@/types/diagnostic';
import type { SourceHealthMap } from '@shared/types/sourceHealth';
import {
  DEFAULT_SOURCE_HEALTH_CONFIG,
  validateSourceHealthConfig,
} from '@shared/types/sourceHealthConfig';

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

// ── Store 实现 ──

export const useDiagnosticStore = create<DiagnosticState>()(
  persist(
    (set, get) => ({
      issues: [],
      selectedIssueId: null,
      sourceHealthThresholdMs: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthThresholdMs,
      sourceHealthCheckIntervalMs: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthCheckIntervalMs,
      sourceHealthDiagCooldownMs: DEFAULT_SOURCE_HEALTH_CONFIG.sourceHealthDiagCooldownMs,
      connectivity: {} as SourceHealthMap,
      connectivityCheckedAt: null,
      connectivityError: null,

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
      // 仅持久化配置字段（问题列表和连通性数据不持久化）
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
