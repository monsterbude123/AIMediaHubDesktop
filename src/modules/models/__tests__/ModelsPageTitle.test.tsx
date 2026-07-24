// src/modules/models/__tests__/ModelsPageTitle.test.tsx
// BUG-3 [P1] RED→GREEN: ModelsPage H2 标题不应被 truncate
//   - 父容器 min-w-0 (V-MT-01) — 防御性,允许子元素收缩
//   - H2 标题必须不被 truncate (V-MT-02 NEW) — "模型管理" 4 字在工作区任何宽度下都不该被截断
//   - 标题文字干净 (V-MT-03) — 无 debug 字符串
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

describe('BUG-3: ModelsPage 标题不应 truncate (V3-A 改进)', () => {
  beforeEach(() => {
    __resetModelScanMockSource();
    setupFetchMock();
  });

  it('V-MT-01 顶层容器 data-testid="models-page" 必须有 min-w-0 类', () => {
    const { container } = render(<ModelsPage />);
    const root = container.querySelector('[data-testid="models-page"]');
    expect(root).not.toBeNull();
    expect(root!.className).toMatch(/min-w-0/);
  });

  it('V-MT-02 H2 标题不应有 truncate 类 (V3-A 改进: 防 4 字中文标题被截断)', () => {
    render(<ModelsPage />);
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toBeInTheDocument();
    expect(heading.className).not.toMatch(/truncate/);
  });

  it('V-MT-03 H2 标题应精简 (不再含 "Phase A mock" debug 字符串)', () => {
    render(<ModelsPage />);
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading.textContent).not.toMatch(/Phase A mock/);
    expect(heading.textContent).not.toMatch(/\(09-model-management/);
  });
});
