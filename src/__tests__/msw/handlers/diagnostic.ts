// src/__tests__/msw/handlers/diagnostic.ts
// 15-bottom-panel-problems: MSW handlers (集成测试 mock 后端)
// Authority: docs/specs/changes/15-bottom-panel-problems/contracts/api-contracts.md §5

import { http, HttpResponse } from 'msw';
import type {
  DiagnosticIssue,
  GetIssuesResponse,
  DeleteIssueResponse,
  DeleteResolvedResponse,
} from '@/types/diagnostic';

/** 共享 mock store，测试间可重置 */
let mockIssues: DiagnosticIssue[] = [];

export const diagnosticHandlers = [
  http.get('/api/diagnostics/issues', ({ request }) => {
    const url = new URL(request.url);
    const level = url.searchParams.get('level');
    const source = url.searchParams.get('source');
    const resolved = url.searchParams.get('resolved');

    let issues = [...mockIssues];
    if (level) issues = issues.filter((i) => i.level === level);
    if (source) issues = issues.filter((i) => i.source === source);
    if (resolved !== null) {
      const wantResolved = resolved === 'true';
      issues = issues.filter((i) => i.resolved === wantResolved);
    }

    const body: GetIssuesResponse = {
      issues,
      total: mockIssues.length,
      unresolved: mockIssues.filter((i) => !i.resolved).length,
    };
    // ponytail: api-client 期望 ApiResponse<T> 包装（success/data 必填）| 添加日期: 2026-07-12
    return HttpResponse.json({
      success: true,
      data: body,
      request_id: 'mock-test-request-id',
    });
  }),

  http.delete('/api/diagnostics/issues', ({ request }) => {
    const url = new URL(request.url);
    const resolved = url.searchParams.get('resolved');
    if (resolved !== 'true') {
      return HttpResponse.json(
        {
          success: false,
          error: { code: 'DIAG_INVALID_PARAM', message: 'resolved must be "true"' },
          request_id: 'mock-test-request-id',
        },
        { status: 400 },
      );
    }
    const before = mockIssues.length;
    mockIssues = mockIssues.filter((i) => !i.resolved);
    const body: DeleteResolvedResponse = { deleted: before - mockIssues.length };
    return HttpResponse.json({
      success: true,
      data: body,
      request_id: 'mock-test-request-id',
    });
  }),

  http.delete('/api/diagnostics/issues/:id', ({ params }) => {
    const { id } = params;
    const idx = mockIssues.findIndex((i) => i.id === id);
    if (idx === -1) {
      return HttpResponse.json(
        {
          success: false,
          error: { code: 'DIAG_NOT_FOUND', message: `Issue ${id} not found` },
          request_id: 'mock-test-request-id',
        },
        { status: 404 },
      );
    }
    mockIssues.splice(idx, 1);
    const body: DeleteIssueResponse = { deleted: 1 };
    return HttpResponse.json({
      success: true,
      data: body,
      request_id: 'mock-test-request-id',
    });
  }),

  http.get('/api/diagnostics/export', () => {
    if (mockIssues.length === 0) {
      return HttpResponse.json(
        {
          success: false,
          error: { code: 'DIAG_NOT_FOUND', message: 'No issues to export' },
          request_id: 'mock-test-request-id',
        },
        { status: 404 },
      );
    }
    // 简化为返回空 zip（实际测试不解析内容）
    const zip = new Blob([new Uint8Array([0x50, 0x4b, 0x05, 0x06])], {
      type: 'application/zip',
    });
    return new HttpResponse(zip, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="amh-diagnostic-test.zip"',
      },
    });
  }),
];

export const setMockIssues = (issues: DiagnosticIssue[]) => {
  mockIssues = [...issues];
};
export const resetMockIssues = () => {
  mockIssues = [];
};
export const getMockIssues = () => [...mockIssues];
