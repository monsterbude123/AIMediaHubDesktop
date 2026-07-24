// src/modules/models/__tests__/ModelsPage.duplicates-v2.test.tsx
// 09-model-management T18 P0: ModelsPage UI/UX 全面优化
// Authority: docs/specs/changes/09-model-management/tasks.md §T18
// TDD: 详情面板 defaultSize=45 + "有重复" chip 始终显示组数 + 实色高亮
//
// T18 变更清单:
//   - Panel: defaultSize 65/35 → 55/45, minSize 35/20 → 35/30
//   - "有重复" chip 始终显示: "有重复 (0 组)" / "有重复 (3 组)"
//   - 重复数 > 0: chip 改用实色 amber (bg-amber-500 text-foreground)
//   - hover tooltip: 列出每组 hash 前缀

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ModelsPage } from '../ModelsPage';
import {
  __resetModelScanMockSource,
} from '../../../hooks/useModelScanSse';
import type { ModelView } from '../types';

// ── Mock 数据 (L7 D21: ModelView camelCase) ──
const MOCK_MODELS: ModelView[] = [
  {
    shortId: 'mock-001',
    displayName: 'lora_a',
    typeLabel: 'lora',
    storageLabel: '热库',
    sizeDisplay: '1.0 MB',
    ratingDisplay: 0,
    rating: null,
    previewAvailable: false,
    previewUrl: null,
    tags: [],
    capabilities: [],
    qualityScores: [],
    lifecycleLabel: '已扫描',
    isFavorite: false,
    isArchived: false,
    modelFamily: 'sdxl',
    framework: 'safetensors',
    source: 'local_scan',
    hashPrefix: 'aabb11223344',
    createdAt: '2026-07-16T00:00:00Z',
    updatedAt: '2026-07-16T00:00:00Z',
  },
  {
    shortId: 'mock-002',
    displayName: 'lora_b',
    typeLabel: 'lora',
    storageLabel: '热库',
    sizeDisplay: '2.0 MB',
    ratingDisplay: 0,
    rating: null,
    previewAvailable: false,
    previewUrl: null,
    tags: [],
    capabilities: [],
    qualityScores: [],
    lifecycleLabel: '已扫描',
    isFavorite: false,
    isArchived: false,
    modelFamily: 'sdxl',
    framework: 'safetensors',
    source: 'local_scan',
    hashPrefix: 'ccdd55667788',
    createdAt: '2026-07-16T00:00:00Z',
    updatedAt: '2026-07-16T00:00:00Z',
  },
];

// ── fetch mock helper ──
function setupFetchMock(opts: {
  duplicateGroups?: Array<{
    hash: string;
    hash_algo: 'blake3' | 'sha256';
    hash_prefix: string;
    count: number;
    total_size_bytes: number;
    models: Array<{ id: number; name: string; file_path: string; file_size: number | null; created_at: string; rating: number | null; is_favorite: boolean }>;
  }>;
} = {}) {
  globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
    const u = new URL(url, 'http://localhost');
    if (u.pathname.endsWith('/api/v1/models')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ data: { items: MOCK_MODELS, total: MOCK_MODELS.length, page: 1, page_size: 20 } }),
      } as Response;
    }
    if (u.pathname.endsWith('/api/v1/models/duplicates')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ data: { groups: opts.duplicateGroups ?? [] } }),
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

describe('T18 P0 — ModelsPage UI/UX 全面优化 (重复可视 + 详情宽度)', () => {
  beforeEach(() => {
    __resetModelScanMockSource();
  });

  it('V-MP-DUP-01 "有重复" chip 始终显示组数: 0 组时 → "有重复 (0 组)"', async () => {
    setupFetchMock({ duplicateGroups: [] });
    render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    const chip = screen.getByTestId('filter-chip-duplicates');
    expect(chip).toBeInTheDocument();
    expect(chip.textContent).toContain('有重复');
    expect(chip.textContent).toContain('0 组');
  });

  it('V-MP-DUP-02 "有重复" chip 显示组数: 3 组时 → "有重复 (3 组)"', async () => {
    setupFetchMock({
      duplicateGroups: [
        { hash: 'aaa', hash_algo: 'blake3', hash_prefix: 'aaa', count: 2, total_size_bytes: 1024, models: [] },
        { hash: 'bbb', hash_algo: 'blake3', hash_prefix: 'bbb', count: 2, total_size_bytes: 1024, models: [] },
        { hash: 'ccc', hash_algo: 'blake3', hash_prefix: 'ccc', count: 2, total_size_bytes: 1024, models: [] },
      ],
    });
    render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    const chip = screen.getByTestId('filter-chip-duplicates');
    expect(chip.textContent).toContain('3 组');
  });

  it('V-MP-DUP-03 "有重复" chip 重复数 > 0: 实色 amber 高亮 (bg-amber-500 text-foreground)', async () => {
    setupFetchMock({
      duplicateGroups: [
        { hash: 'aaa', hash_algo: 'blake3', hash_prefix: 'aaa', count: 2, total_size_bytes: 1024, models: [] },
      ],
    });
    render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    const chip = screen.getByTestId('filter-chip-duplicates');
    expect(chip.className).toContain('bg-amber-500');
    expect(chip.className).toContain('text-foreground');
  });

  it('V-MP-DUP-04 "有重复" chip 重复数 = 0: 暗色背景 (border-amber-500/30 bg-amber-500/10)', async () => {
    setupFetchMock({ duplicateGroups: [] });
    render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    const chip = screen.getByTestId('filter-chip-duplicates');
    expect(chip.className).toContain('border-amber-500/30');
    expect(chip.className).toContain('bg-amber-500/10');
    // 0 组时不应有实色 bg-amber-500 (用词边界匹配,避免误匹配 bg-amber-500/10)
    expect(chip.className).not.toMatch(/(^|\s)bg-amber-500(\s|$)/);
  });

  it('V-MP-DUP-05 chip hover tooltip: 列出每组 hash 前缀', async () => {
    setupFetchMock({
      duplicateGroups: [
        { hash: 'aaaa', hash_algo: 'blake3', hash_prefix: 'aaaa', count: 2, total_size_bytes: 1024, models: [] },
        { hash: 'bbbb', hash_algo: 'blake3', hash_prefix: 'bbbb', count: 2, total_size_bytes: 1024, models: [] },
      ],
    });
    render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    const chip = screen.getByTestId('filter-chip-duplicates');
    const title = chip.getAttribute('title');
    expect(title).toContain('aaaa');
    expect(title).toContain('bbbb');
  });

  it('V-MP-DRW-06 列表 Panel 改造: 详情已切换为 Drawer, 列表占父容器 100% 整宽', async () => {
    setupFetchMock();
    const { container } = render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    // T19: PanelGroup 已移除,列表外层直接 h-full overflow-auto p-4
    const list = container.querySelector('[data-testid="models-list-panel"]');
    expect(list).toBeInTheDocument();
    expect(list).toHaveClass('h-full');
    expect(list).toHaveClass('overflow-auto');
    // 父容器不存在 data-panel-size (PanelGroup 已删除)
    expect(list?.getAttribute('data-panel-size')).toBeNull();
  });

  it('V-MP-DRW-07 默认不渲染 ModelDetailPanel 内容 (selectedModel=null → 详情不挂载)', async () => {
    setupFetchMock();
    const { container } = render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    // 详情 panel testid 已废弃: 不应再渲染 models-detail-panel
    expect(container.querySelector('[data-testid="models-detail-panel"]')).toBeNull();
    // drawer 节点存在但内容不渲染
    const drawer = container.querySelector('[data-testid="model-detail-drawer"]');
    expect(drawer).toBeInTheDocument();
    expect(drawer).toHaveClass('translate-x-full');
    expect(container.querySelector('[data-testid="model-detail"]')).toBeNull();
  });

  it('V-MP-DRW-08 选中模型后: drawer 打开 (translate-x-0) + ModelDetailPanel 渲染', async () => {
    setupFetchMock();
    const { container } = render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('model-card-mock-001'));
    await waitFor(() => {
      expect(screen.getByTestId('model-detail')).toBeInTheDocument();
    });
    const drawer = container.querySelector('[data-testid="model-detail-drawer"]');
    expect(drawer).toHaveClass('translate-x-0');
    // ModelDetailPanel 内部 testid 存在
    expect(screen.getByTestId('model-detail-title-wrapper')).toBeInTheDocument();
  });
});
