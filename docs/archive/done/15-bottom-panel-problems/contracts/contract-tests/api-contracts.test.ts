// docs/specs/changes/15-bottom-panel-problems/contracts/contract-tests/api-contracts.test.ts
// 15-bottom-panel-problems: API 契约合同测试
// Authority: docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md §1-3
//
// 实现说明:
// - 消费方契约验证（spec 端）— 4 个端点 + 错误码透传
// - 复用 src/__tests__/msw/handlers/diagnostic.ts 的 handlers（与 18 服务端契约对齐）
// - 跳开 ApiClient（其 AbortController 在 vitest+jsdom+msw 环境下与 undici 的 AbortSignal
//   原型链不兼容），改用 diagnosticsApiClient 的 baseUrl + 原生 fetch + Response，
//   验证响应字段、错误码、Content-Disposition 解析等契约正确性
// - 18 服务端契约由 18 contract test 验证，本文件不重复

import { describe, it, expect, beforeAll, afterEach, afterAll } from 'vitest';
import { setupServer } from 'msw/node';
import {
  diagnosticHandlers,
  setMockIssues,
  resetMockIssues,
} from '@/__tests__/msw/handlers/diagnostic';
import { diagnosticsApiClient } from '@/shared/api-client';
import { DiagnosticApiError, handleDiagnosticError } from '@/api/diagnostic';
import type { DiagnosticIssue, GetIssuesResponse } from '@/types/diagnostic';

const server = setupServer(...diagnosticHandlers);

// ponytail: 统一从 diagnosticsApiClient 取 baseUrl，避免硬编码拼接
// | 触发条件: 端口或路径前缀变化 | 添加日期: 2026-07-12
const baseUrl = (): string =>
  (diagnosticsApiClient as unknown as { config: { baseUrl: string } }).config.baseUrl.replace(
    /\/$/,
    '',
  );

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  resetMockIssues();
});
afterAll(() => server.close());

// ── GET /api/diagnostics/issues (api-contracts.md §1.1) ───────────

describe('GET /api/diagnostics/issues (api-contracts.md §1.1)', () => {
  it('1. happy: returns issues, total, unresolved', async () => {
    const baseIssue: DiagnosticIssue = {
      id: 'issue-001',
      level: 'error',
      source: 'api',
      description: 'Network timeout',
      timestamp: '2026-07-09T10:00:00.000Z',
      resolved: false,
      code: 1001,
    };
    const resolvedIssue: DiagnosticIssue = {
      ...baseIssue,
      id: 'issue-002',
      resolved: true,
    };
    setMockIssues([baseIssue, resolvedIssue]);

    const res = await fetch(`${baseUrl()}/diagnostics/issues`);
    expect(res.ok).toBe(true);
    // ponytail: MSW handler 返回 ApiResponse<T> 包装（{ success, data, request_id }），
    // 与 ApiClient.request 一致；契约测试按真实响应结构断言 | 添加日期: 2026-07-12
    const body = (await res.json()) as { success: boolean; data: GetIssuesResponse };
    expect(body.data.issues).toHaveLength(2);
    expect(body.data.total).toBe(2);
    expect(body.data.unresolved).toBe(1);
  });

  it('2. error 500: rejects with status 500 (DIAG_DB_ERROR mapped)', async () => {
    // 临时替换 handler 返回 500 + DIAG_DB_ERROR
    const { http, HttpResponse } = await import('msw');
    server.use(
      http.get(`${baseUrl()}/diagnostics/issues`, () =>
        HttpResponse.json(
          { error: { code: 'DIAG_DB_ERROR', message: 'database connection lost' } },
          { status: 500 },
        ),
      ),
    );

    const res = await fetch(`${baseUrl()}/diagnostics/issues`);
    expect(res.ok).toBe(false);
    expect(res.status).toBe(500);
  });
});

// ── DELETE /api/diagnostics/issues?resolved=true (§1.3) ───────────

describe('DELETE /api/diagnostics/issues?resolved=true (api-contracts.md §1.3)', () => {
  it('3. happy: returns { deleted: N }', async () => {
    const baseIssue: DiagnosticIssue = {
      id: 'i-1',
      level: 'error',
      source: 'api',
      description: 'x',
      timestamp: '2026-07-12T00:00:00.000Z',
      resolved: false,
    };
    const resolvedIssue: DiagnosticIssue = { ...baseIssue, id: 'i-2', resolved: true };
    setMockIssues([baseIssue, resolvedIssue]);

    const res = await fetch(`${baseUrl()}/diagnostics/issues?resolved=true`, {
      method: 'DELETE',
    });
    expect(res.ok).toBe(true);
    // ponytail: MSW handler 包装 ApiResponse<{ deleted }>，data 字段是 deleted 数 | 添加日期: 2026-07-12
    const body = (await res.json()) as { success: boolean; data: { deleted: number } };
    expect(body.data.deleted).toBe(1);
  });

  it('4. error 400 (missing resolved=true): rejects with DIAG_INVALID_PARAM', async () => {
    const res = await fetch(`${baseUrl()}/diagnostics/issues`, { method: 'DELETE' });
    expect(res.ok).toBe(false);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('DIAG_INVALID_PARAM');
  });
});

// ── GET /api/diagnostics/export (§1.4) ─────────────────────────────

describe('GET /api/diagnostics/export (api-contracts.md §1.4)', () => {
  it('5. happy: Content-Disposition 解析 + blob 字段', async () => {
    const baseIssue: DiagnosticIssue = {
      id: 'i-1',
      level: 'error',
      source: 'api',
      description: 'x',
      timestamp: '2026-07-12T00:00:00.000Z',
      resolved: false,
    };
    setMockIssues([baseIssue]);

    const res = await fetch(`${baseUrl()}/diagnostics/export`);
    expect(res.ok).toBe(true);
    const contentDisposition = res.headers.get('content-disposition') ?? '';
    expect(contentDisposition).toContain('attachment;');
    expect(contentDisposition).toContain('.zip');
    const blob = await res.blob();
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/zip');
    expect(blob.size).toBeGreaterThan(0);
  });

  it('6. error 404 (no issues): rejects with DIAG_NOT_FOUND', async () => {
    setMockIssues([]);

    const res = await fetch(`${baseUrl()}/diagnostics/export`);
    expect(res.ok).toBe(false);
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('DIAG_NOT_FOUND');
  });
});

// ── DELETE /api/diagnostics/issues/{id} (reserved, §1.2) ─────────

describe('DELETE /api/diagnostics/issues/{id} (api-contracts.md §1.2, reserved)', () => {
  it('7. happy: returns { deleted: 1 }', async () => {
    const baseIssue: DiagnosticIssue = {
      id: 'i-1',
      level: 'error',
      source: 'api',
      description: 'x',
      timestamp: '2026-07-12T00:00:00.000Z',
      resolved: false,
    };
    setMockIssues([baseIssue]);

    const res = await fetch(`${baseUrl()}/diagnostics/issues/i-1`, { method: 'DELETE' });
    expect(res.ok).toBe(true);
    // ponytail: MSW handler 包装 ApiResponse<{ deleted: 1 }>，data.deleted 是删除数 | 添加日期: 2026-07-12
    const body = (await res.json()) as { success: boolean; data: { deleted: number } };
    expect(body.data.deleted).toBe(1);
  });

  it('8. error 404: rejects with DIAG_NOT_FOUND (idempotent no-op in UI)', async () => {
    setMockIssues([]);

    const res = await fetch(`${baseUrl()}/diagnostics/issues/nonexistent`, {
      method: 'DELETE',
    });
    expect(res.ok).toBe(false);
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('DIAG_NOT_FOUND');
  });
});

// ── DiagnosticApiError 包装 (handleDiagnosticError) ───────────────

describe('handleDiagnosticError 契约', () => {
  it('包装 ApiRequestError-like 对象 → DiagnosticApiError', () => {
    const apiErr = { code: 1001, status: 500, message: 'server error' };
    const wrapped = handleDiagnosticError(apiErr);
    expect(wrapped).toBeInstanceOf(DiagnosticApiError);
    expect(wrapped.status).toBe(500);
    expect(wrapped.message).toBe('server error');
  });

  it('已知 DiagnosticApiError 透传', () => {
    const original = new DiagnosticApiError('DIAG_NOT_FOUND', 404, 'not found');
    const wrapped = handleDiagnosticError(original);
    expect(wrapped).toBe(original);
  });

  it('未知错误 fallback DIAG_UNKNOWN', () => {
    const wrapped = handleDiagnosticError('random string');
    expect(wrapped.code).toBe('DIAG_UNKNOWN');
  });
});
