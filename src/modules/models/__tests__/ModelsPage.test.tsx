// src/modules/models/__tests__/ModelsPage.test.tsx
// 09-model-management: ModelsPage 真实数据 + model_type 筛选
// Authority: Phase B Step 5 B5-2
// TDD: 4+ test cases 覆盖真实数据加载 + 4 chip 筛选
//
// L7 D21 治本 (2026-07-17): 改用 ModelView (camelCase) + shortId
//   - MOCK_MODELS: id+name+model_type 等 → shortId+displayName+typeLabel 等
//   - model-card-{id} → model-card-{shortId}
//   - fetch mock 返回 ModelView 格式
// 注: 真实 API 后端 ModelView 序列化由 L7 Fix 1 治本保证

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ModelsPage } from '../ModelsPage';
import {
  __triggerModelScanMockEvent,
  __resetModelScanMockSource,
} from '../../../hooks/useModelScanSse';
import type { ModelView } from '../types';

// ── 真实 5 个 ModelView mock (L7 D21 治本) ──
const MOCK_MODELS: ModelView[] = [
  {
    shortId: 'mock-001',
    displayName: '真 · 全能钢笔画',
    typeLabel: 'lora',
    storageLabel: '热库',
    sizeDisplay: '584.3 MB',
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
    modelFamily: 'flux.1',
    framework: 'safetensors',
    source: 'local_scan',
    hashPrefix: 'cc6d9deaeb40',
    createdAt: '2026-07-16T00:00:00Z',
    updatedAt: '2026-07-16T00:00:00Z',
  },
  {
    shortId: 'mock-002',
    displayName: '绘梦国韵_如梦令',
    typeLabel: 'lora',
    storageLabel: '热库',
    sizeDisplay: '18.4 MB',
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
    modelFamily: 'flux.1',
    framework: 'safetensors',
    source: 'local_scan',
    hashPrefix: '7a091a27e2ac',
    createdAt: '2026-07-16T00:00:00Z',
    updatedAt: '2026-07-16T00:00:00Z',
  },
  {
    shortId: 'mock-003',
    displayName: 'Qwen3-VL-4B',
    typeLabel: 'llm',
    storageLabel: '热库',
    sizeDisplay: '5.0 GB',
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
    modelFamily: 'qwen',
    framework: 'safetensors',
    source: 'local_scan',
    hashPrefix: 'd5a766c58587',
    createdAt: '2026-07-16T00:00:00Z',
    updatedAt: '2026-07-16T00:00:00Z',
  },
  {
    shortId: 'mock-004',
    displayName: 'sd_xl_base_1.0',
    typeLabel: 'checkpoint',
    storageLabel: '热库',
    sizeDisplay: '6.5 GB',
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
    hashPrefix: 'abc123456789',
    createdAt: '2026-07-16T00:00:00Z',
    updatedAt: '2026-07-16T00:00:00Z',
  },
  {
    shortId: 'mock-005',
    displayName: 'sdxl_vae',
    typeLabel: 'vae',
    storageLabel: '热库',
    sizeDisplay: '319.4 MB',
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
    hashPrefix: 'def456789012',
    createdAt: '2026-07-16T00:00:00Z',
    updatedAt: '2026-07-16T00:00:00Z',
  },
];

// ── fetch mock helper (返回 ModelView 格式) ──
function setupFetchMock(extraRoutes: Record<string, unknown> = {}) {
  globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
    const u = new URL(url, 'http://localhost');
    if (u.pathname.endsWith('/api/v1/models')) {
      const modelType = u.searchParams.get('model_type');
      const filtered = modelType
        ? MOCK_MODELS.filter((m) => m.typeLabel === modelType)
        : MOCK_MODELS;
      return {
        ok: true,
        status: 200,
        json: async () => ({ data: { items: filtered, total: filtered.length, page: 1, page_size: 20 } }),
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
      return {
        ok: true,
        status: 200,
        json: async () => ({ data: [] }),
      } as Response;
    }
    if (u.pathname.endsWith('/api/v1/models/scan/orphans')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ data: [] }),
      } as Response;
    }
    if (extraRoutes[u.pathname]) {
      return {
        ok: true,
        status: 200,
        json: async () => extraRoutes[u.pathname],
      } as Response;
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ data: {} }),
    } as Response;
  }) as unknown as typeof fetch;
}

describe('ModelsPage — 真实数据加载 (L7 D21 治本: ModelView + shortId)', () => {
  beforeEach(() => {
    __resetModelScanMockSource();
    setupFetchMock();
  });

  it('V-MP-01 初次加载: GET /api/v1/models → 渲染列表', async () => {
    render(<ModelsPage />);
    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/models')
      );
    });
    // L7 D21: 卡片 testid 使用 shortId
    expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    expect(screen.getByTestId('model-card-mock-003')).toBeInTheDocument();
    expect(screen.getByTestId('model-card-mock-005')).toBeInTheDocument();
  });

  it('V-MP-02 显示 model_type 筛选 chip (lora/llm/checkpoint/vae/all)', async () => {
    render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    // 5 个 chip (all + 4 类型)
    expect(screen.getByTestId('filter-chip-all')).toBeInTheDocument();
    expect(screen.getByTestId('filter-chip-lora')).toBeInTheDocument();
    expect(screen.getByTestId('filter-chip-llm')).toBeInTheDocument();
    expect(screen.getByTestId('filter-chip-checkpoint')).toBeInTheDocument();
    expect(screen.getByTestId('filter-chip-vae')).toBeInTheDocument();
  });

  it('V-MP-03 点击 lora chip → 重新 fetch with model_type=lora', async () => {
    render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('filter-chip-lora'));
    await waitFor(() => {
      const calls = (globalThis.fetch as unknown as { mock: { calls: [string][] } }).mock.calls;
      // T17 P0: listDuplicates 是平行 fetch,可能在 listModels 之后,
      //   因此不能只看最后一通,需要检查所有 call
      const allCalls = calls.map((c) => c[0] ?? '').join('\n');
      expect(allCalls).toContain('model_type=lora');
    });
    // 验证只显示 lora 类型
    expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    expect(screen.getByTestId('model-card-mock-002')).toBeInTheDocument();
    expect(screen.queryByTestId('model-card-mock-003')).not.toBeInTheDocument();
  });

  it('V-MP-04 搜索框过滤 (按 displayName/file_name)', async () => {
    render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    const search = screen.getByTestId('models-search');
    fireEvent.change(search, { target: { value: 'Qwen' } });
    await waitFor(() => {
      const calls = (globalThis.fetch as unknown as { mock: { calls: [string][] } }).mock.calls;
      // T17 P0: 搜索触发 listModels + listDuplicates 两个平行 fetch
      const allCalls = calls.map((c) => c[0] ?? '').join('\n');
      expect(allCalls).toContain('search=Qwen');
    });
  });

  it('V-MP-05 卡片显示 typeLabel + modelFamily + framework + hashPrefix', async () => {
    // L7 D21 治本: typeLabel/modelFamily/framework/hashPrefix (camelCase)
    render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    const card = screen.getByTestId('model-card-mock-001');
    // typeLabel 显示
    expect(card.textContent).toContain('lora');
    // hashPrefix (mock 中为 'cc6d9deaeb40',即原 blake3 前 12 位)
    expect(card.textContent).toContain('cc6d9deaeb40');
  });

  it('V-MP-06 打开 ScannerDialog: 点击扫描按钮 → 弹窗显示', async () => {
    render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('btn-open-scanner'));
    expect(screen.getByTestId('scanner-dialog')).toBeInTheDocument();
  });

  it('V-MP-07 加载状态显示 "加载中…"', () => {
    // fetch 不立即 resolve → 显示 loading
    globalThis.fetch = vi.fn().mockImplementation(
      () => new Promise(() => { /* 永不 resolve */ })
    ) as unknown as typeof fetch;
    render(<ModelsPage />);
    expect(screen.getByText('加载中…')).toBeInTheDocument();
  });

  it('V-MP-08 fetch 失败显示 listModelsError 红框 (Phase D BUG-C: 错误分离)', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('网络错误')) as unknown as typeof fetch;
    render(<ModelsPage />);
    await waitFor(() => {
      // Phase D BUG-C 修复: listModels 错误用专用红框显示,不显示在通用 error-banner
      expect(screen.getByTestId('list-models-error')).toBeInTheDocument();
    });
    expect(screen.getByTestId('list-models-error').textContent).toContain('网络错误');
    // 通用 error-banner 不应显示(避免重复错误提示)
    expect(screen.queryByTestId('error-banner')).not.toBeInTheDocument();
  });
});
