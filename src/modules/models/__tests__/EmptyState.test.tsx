// src/modules/models/__tests__/EmptyState.test.tsx
// Phase D BUG-C 修复测试: 文案 + 错误状态分离
// 修复前: 0 models 时显示 "暂无模型。点击 [扫描入库] 开始 (mock 数据)" — mock-first 残留文案
// 修复后:
//   - 0 models + 无错误: "暂无模型。点击「扫描入库」开始扫描本地模型仓库。"
//   - 0 models + listModels 失败: 红框 "无法连接后端服务: <message>"
// 关键: listModelsError 与通用 error 分离,避免扫描/标签/下载错误覆盖列表错误

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { ModelsPage } from '../ModelsPage';
import { __resetModelScanMockSource } from '../../../hooks/useModelScanSse';

function setupFetchMockEmptyList() {
  globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
    const u = new URL(url, 'http://localhost');
    if (u.pathname.endsWith('/api/v1/models')) {
      // 返回 0 models
      return {
        ok: true,
        status: 200,
        json: async () => ({ data: { items: [], total: 0, page: 1, page_size: 20 } }),
      } as Response;
    }
    if (u.pathname.endsWith('/api/v1/models/duplicates')) {
      // T17 P0: ModelsPage 同步拉取重复组用于 "有重复" 筛选
      return {
        ok: true,
        status: 200,
        json: async () => ({ data: { groups: [] } }),
      } as Response;
    }
    if (u.pathname.endsWith('/api/v1/models/scan/history')) {
      return { ok: true, status: 200, json: async () => ({ data: [] }) } as Response;
    }
    if (u.pathname.endsWith('/api/v1/models/scan/orphans')) {
      return { ok: true, status: 200, json: async () => ({ data: [] }) } as Response;
    }
    return { ok: true, status: 200, json: async () => ({ data: {} }) } as Response;
  }) as unknown as typeof fetch;
}

function setupFetchMockFailure(message = 'HTTP 500 Internal Server Error') {
  globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
    const u = new URL(url, 'http://localhost');
    if (u.pathname.endsWith('/api/v1/models')) {
      return {
        ok: false,
        status: 500,
        json: async () => ({ error: { message } }),
      } as Response;
    }
    if (u.pathname.endsWith('/api/v1/models/duplicates')) {
      // T17 P0: 错误场景下 listModels 失败时,listDuplicates 也连带失败
      return {
        ok: false,
        status: 500,
        json: async () => ({ error: { message } }),
      } as Response;
    }
    if (u.pathname.endsWith('/api/v1/models/scan/history')) {
      return { ok: true, status: 200, json: async () => ({ data: [] }) } as Response;
    }
    if (u.pathname.endsWith('/api/v1/models/scan/orphans')) {
      return { ok: true, status: 200, json: async () => ({ data: [] }) } as Response;
    }
    return { ok: true, status: 200, json: async () => ({ data: {} }) } as Response;
  }) as unknown as typeof fetch;
}

describe('ModelsPage — Phase D BUG-C EmptyState 文案 + 错误状态分离', () => {
  beforeEach(() => {
    __resetModelScanMockSource();
  });

  it('🔴RED→🟢GREEN: 0 models + 无错误: 显示新文案(无 "mock 数据" 字样)', async () => {
    setupFetchMockEmptyList();
    render(<ModelsPage />);

    await waitFor(() => {
      expect(screen.getByTestId('empty-state')).toBeInTheDocument();
    });

    // 新文案: "暂无模型。点击「扫描入库」开始扫描本地模型仓库。"
    const empty = screen.getByTestId('empty-state');
    expect(empty.textContent).toContain('暂无模型');
    expect(empty.textContent).toContain('扫描入库');
    expect(empty.textContent).toContain('扫描本地模型仓库');

    // 旧 mock 文案必须移除
    expect(empty.textContent).not.toContain('mock 数据');
  });

  it('🟢GREEN: 0 models + listModels 失败: 显示 listModelsError 红框', async () => {
    setupFetchMockFailure('listModels failed: HTTP 500');

    render(<ModelsPage />);

    await waitFor(() => {
      expect(screen.getByTestId('list-models-error')).toBeInTheDocument();
    });

    const errBox = screen.getByTestId('list-models-error');
    expect(errBox.textContent).toContain('无法连接后端服务');
    expect(errBox.textContent).toContain('listModels failed: HTTP 500');
    expect(errBox.textContent).toContain('dev-service.sh start');
  });

  it('🟢GREEN: 0 models + listModels 失败: 不显示空状态 (空状态被错误覆盖)', async () => {
    setupFetchMockFailure('listModels failed: HTTP 500');

    render(<ModelsPage />);

    await waitFor(() => {
      expect(screen.getByTestId('list-models-error')).toBeInTheDocument();
    });

    // 错误状态下,空状态不应同时显示
    expect(screen.queryByTestId('empty-state')).not.toBeInTheDocument();
  });

  it('🟢GREEN: 0 models + listModels 失败: 使用主题色 (红框 bg-red-500/10)', async () => {
    setupFetchMockFailure('listModels failed: HTTP 500');

    render(<ModelsPage />);

    await waitFor(() => {
      const errBox = screen.getByTestId('list-models-error');
      // className 包含 bg-red-500/10 主题色 (BUG-4 主题色规范)
      expect(errBox.className).toContain('bg-red-500/10');
      expect(errBox.className).toContain('border-red-500/30');
    });
  });
});
