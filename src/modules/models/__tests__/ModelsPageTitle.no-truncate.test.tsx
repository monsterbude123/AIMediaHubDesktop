// src/modules/models/__tests__/ModelsPageTitle.no-truncate.test.tsx
// V3-A RED→GREEN: ModelsPage h2 标题必须保持完整不被截断
//   - 4 字中文标题("模型管理")在工作区任何宽度下都不该被 truncate
//   - 必须加 shrink-0 防止被 flex 容器挤压
//   - 必须加 data-testid="models-page-title" 方便 E2E 断言
// Authority: docs/specs/changes/09-model-management/buglist.md §3 + V3-A 改进

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ModelsPage } from '../ModelsPage';
import { __resetModelScanMockSource } from '../../../hooks/useModelScanSse';

function setupFetchMock() {
  globalThis.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ data: { items: [], total: 0, page: 1, page_size: 20 } }),
  }) as unknown as typeof fetch;
}

describe('V3-A: ModelsPage 标题完整不被截断 (no-truncate)', () => {
  beforeEach(() => {
    __resetModelScanMockSource();
    setupFetchMock();
  });

  it('V3A-01 标题元素存在 data-testid="models-page-title"', () => {
    render(<ModelsPage />);
    const title = screen.getByTestId('models-page-title');
    expect(title).toBeInTheDocument();
  });

  it('V3A-02 标题 textContent 完整为 "模型管理"', () => {
    render(<ModelsPage />);
    const title = screen.getByTestId('models-page-title');
    expect(title.textContent).toBe('模型管理');
  });

  it('V3A-03 标题 className 不含 truncate (V3-A 修复目标)', () => {
    render(<ModelsPage />);
    const title = screen.getByTestId('models-page-title');
    expect(title.className).not.toMatch(/truncate/);
  });

  it('V3A-04 标题 className 含 shrink-0 (防 flex 挤压)', () => {
    render(<ModelsPage />);
    const title = screen.getByTestId('models-page-title');
    expect(title.className).toMatch(/shrink-0/);
  });
});
