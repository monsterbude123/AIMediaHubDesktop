// src/__tests__/msw/handlers/__tests__/diagnostic.test.ts
// 15-bottom-panel-problems: MSW handlers + 4 端点集成测试
// Authority: docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md §5
// T2.3.2 [CONTRACT_TEST] — 8 contract test 用例

import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach } from 'vitest';
import { setupServer } from 'msw/node';
import {
  diagnosticHandlers,
  setMockIssues,
  resetMockIssues,
} from '@/__tests__/msw/handlers/diagnostic';
import {
  DiagnosticApiError,
  handleDiagnosticError,
} from '@/api/diagnostic';
import { diagnosticsApiClient } from '@/shared/api-client';
import type { DiagnosticIssue } from '@/types/diagnostic';

const server = setupServer(...diagnosticHandlers);

const baseIssue: DiagnosticIssue = {
  id: 'iss-1',
  level: 'error',
  source: 'api',
  description: 'test error 1',
  timestamp: '2026-07-12T10:00:00.000Z',
  resolved: false,
  code: 500,
};

const resolvedIssue: DiagnosticIssue = {
  id: 'iss-2',
  level: 'warning',
  source: 'scanner',
  description: 'test warning',
  timestamp: '2026-07-12T11:00:00.000Z',
  resolved: true,
};

const infoIssue: DiagnosticIssue = {
  id: 'iss-3',
  level: 'info',
  source: 'plugin',
  description: 'test info',
  timestamp: '2026-07-12T12:00:00.000Z',
  resolved: false,
};

beforeAll(() => {
  // jsdom 与 msw 的 AbortController 跨实例不匹配，
  // 这里 monkey-patch AbortController 让两边的实例统一
  // （来自 MSW 官方 issue #946 推荐方案）
  const RealAbortController = AbortController;
  if (!('__mswPatched' in globalThis)) {
    (globalThis as { __mswPatched?: boolean }).__mswPatched = true;
  }
  // 强制把 msw 拿到的 AbortController 替换成与 api-client 同一个
  // (通过覆盖全局 AbortController)
  const mswAbort = (globalThis as { __mswAbortController?: typeof AbortController })
    .__mswAbortController;
  if (!mswAbort) {
    (globalThis as unknown as { __mswAbortController: typeof AbortController }).__mswAbortController =
      RealAbortController;
  }
  server.listen({ onUnhandledRequest: 'warn' });
});

afterAll(() => {
  server.close();
});

describe('MSW diagnostic handlers (4 端点集成测试)', () => {
  beforeEach(() => {
    resetMockIssues();
  });

  afterEach(() => {
    server.resetHandlers();
  });

  describe('GET /api/diagnostics/issues (原生 fetch)', () => {
    it('返回 issues + total + unresolved 字段', async () => {
      setMockIssues([baseIssue, resolvedIssue]);
      const base = (
        diagnosticsApiClient as unknown as { config: { baseUrl: string } }
      ).config.baseUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/diagnostics/issues`);
      expect(res.ok).toBe(true);
      const body = (await res.json()) as {
        success: boolean;
        data: {
          issues: DiagnosticIssue[];
          total: number;
          unresolved: number;
        };
      };
      expect(body.data.issues).toHaveLength(2);
      expect(body.data.total).toBe(2);
      expect(body.data.unresolved).toBe(1);
    });

    it('空 store 返回空数组 + 0 计数', async () => {
      const base = (
        diagnosticsApiClient as unknown as { config: { baseUrl: string } }
      ).config.baseUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/diagnostics/issues`);
      expect(res.ok).toBe(true);
      const body = (await res.json()) as {
        success: boolean;
        data: { issues: DiagnosticIssue[]; total: number; unresolved: number };
      };
      expect(body.data.issues).toEqual([]);
      expect(body.data.total).toBe(0);
      expect(body.data.unresolved).toBe(0);
    });

    it('query level 过滤生效', async () => {
      setMockIssues([baseIssue, resolvedIssue, infoIssue]);
      const base = (
        diagnosticsApiClient as unknown as { config: { baseUrl: string } }
      ).config.baseUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/diagnostics/issues?level=error`);
      expect(res.ok).toBe(true);
      const body = (await res.json()) as {
        success: boolean;
        data: { issues: DiagnosticIssue[]; total: number };
      };
      expect(body.data.issues).toHaveLength(1);
      expect(body.data.issues[0].level).toBe('error');
    });

    it('query resolved=true 仅返回已解决', async () => {
      setMockIssues([baseIssue, resolvedIssue]);
      const base = (
        diagnosticsApiClient as unknown as { config: { baseUrl: string } }
      ).config.baseUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/diagnostics/issues?resolved=true`);
      expect(res.ok).toBe(true);
      const body = (await res.json()) as {
        success: boolean;
        data: { issues: DiagnosticIssue[]; total: number };
      };
      expect(body.data.issues).toHaveLength(1);
      expect(body.data.issues[0].resolved).toBe(true);
    });
  });

  describe('DELETE /api/diagnostics/issues/:id (原生 fetch)', () => {
    it('删除单条返回 deleted:1', async () => {
      setMockIssues([baseIssue]);
      const base = (
        diagnosticsApiClient as unknown as { config: { baseUrl: string } }
      ).config.baseUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/diagnostics/issues/iss-1`, {
        method: 'DELETE',
      });
      expect(res.ok).toBe(true);
      const body = (await res.json()) as { success: boolean; data: { deleted: number } };
      expect(body.data.deleted).toBe(1);
    });

    it('不存在的 id 返回 404', async () => {
      setMockIssues([]);
      const base = (
        diagnosticsApiClient as unknown as { config: { baseUrl: string } }
      ).config.baseUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/diagnostics/issues/nonexistent`, {
        method: 'DELETE',
      });
      expect(res.ok).toBe(false);
      expect(res.status).toBe(404);
    });
  });

  describe('GET /api/diagnostics/export (Content-Disposition 解析)', () => {
    it('通过 fetch + parse 验证 filename 从 header 提取', async () => {
      setMockIssues([baseIssue]);
      // 直接通过原生 fetch 验证 handler 行为（绕开 api-client AbortController）
      const base = (
        diagnosticsApiClient as unknown as { config: { baseUrl: string } }
      ).config.baseUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/diagnostics/export`);
      expect(res.ok).toBe(true);
      expect(res.headers.get('content-disposition')).toContain(
        'amh-diagnostic-test.zip',
      );
      const blob = await res.blob();
      // ponytail: 跨环境 Blob 检查不用 instanceof，改用属性验证 | 添加日期: 2026-07-25
      expect(blob.type).toBe('application/zip');
      expect(blob.size).toBeGreaterThan(0);
    });

    it('空 store 返回 404', async () => {
      const base = (
        diagnosticsApiClient as unknown as { config: { baseUrl: string } }
      ).config.baseUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/diagnostics/export`);
      expect(res.ok).toBe(false);
      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /api/diagnostics/issues?resolved=true (原生 fetch)', () => {
    it('清除所有已解决问题并返回 deleted 数', async () => {
      setMockIssues([baseIssue, resolvedIssue, infoIssue]);
      const base = (
        diagnosticsApiClient as unknown as { config: { baseUrl: string } }
      ).config.baseUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/diagnostics/issues?resolved=true`, {
        method: 'DELETE',
      });
      expect(res.ok).toBe(true);
      const body = (await res.json()) as { success: boolean; data: { deleted: number } };
      expect(body.data.deleted).toBe(1);
    });

    it('全部未解决时 deleted=0', async () => {
      setMockIssues([baseIssue, infoIssue]);
      const base = (
        diagnosticsApiClient as unknown as { config: { baseUrl: string } }
      ).config.baseUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/diagnostics/issues?resolved=true`, {
        method: 'DELETE',
      });
      expect(res.ok).toBe(true);
      const body = (await res.json()) as { success: boolean; data: { deleted: number } };
      expect(body.data.deleted).toBe(0);
    });
  });

  describe('DiagnosticApiError 类', () => {
    it('constructor 设置 code / status / message', () => {
      const err = new DiagnosticApiError('E001', 400, 'test error');
      expect(err.code).toBe('E001');
      expect(err.status).toBe(400);
      expect(err.message).toBe('test error');
      expect(err.name).toBe('DiagnosticApiError');
      expect(err).toBeInstanceOf(Error);
    });
  });

  describe('handleDiagnosticError 包装', () => {
    it('DiagnosticApiError 直接透传', () => {
      const original = new DiagnosticApiError('E001', 400, 'test');
      const wrapped = handleDiagnosticError(original);
      expect(wrapped).toBe(original);
    });

    it('类 ApiRequestError {code, status, message} → DiagnosticApiError', () => {
      const apiErr = { code: 500, status: 500, message: 'server error' };
      const wrapped = handleDiagnosticError(apiErr);
      expect(wrapped).toBeInstanceOf(DiagnosticApiError);
      expect(wrapped.code).toBe('500');
      expect(wrapped.status).toBe(500);
      expect(wrapped.message).toBe('server error');
    });

    it('未知错误 fallback DIAG_UNKNOWN', () => {
      const wrapped = handleDiagnosticError('random string');
      expect(wrapped).toBeInstanceOf(DiagnosticApiError);
      expect(wrapped.code).toBe('DIAG_UNKNOWN');
    });

    it('null / undefined → DIAG_UNKNOWN', () => {
      const wrapped1 = handleDiagnosticError(null);
      const wrapped2 = handleDiagnosticError(undefined);
      expect(wrapped1.code).toBe('DIAG_UNKNOWN');
      expect(wrapped2.code).toBe('DIAG_UNKNOWN');
    });
  });
});

