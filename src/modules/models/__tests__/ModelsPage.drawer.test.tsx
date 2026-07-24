// src/modules/models/__tests__/ModelsPage.drawer.test.tsx
// T19 P0: 详情面板从 PanelGroup(25%/75%) 改为 "默认收起 + 全屏 Drawer"
// Authority: docs/specs/changes/09-model-management/tasks.md §T19
// TDD 验证:
//   - 列表默认占父容器 100% 整宽 (无 PanelGroup 包裹)
//   - 默认 drawer 不可见 (translate-x-full)
//   - 点击列表项 → drawer 滑入 + 详情渲染
//   - 关闭按钮 → drawer 滑出 (translate-x-full)
//   - drawer 打开时点击其他列表项 → 详情内容更新 (不重置 drawer 位置)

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
];

// ── fetch mock helper ──
function setupFetchMock() {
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

describe('T19 P0 — ModelsPage 详情面板改为 "默认收起 + 全屏 Drawer"', () => {
  beforeEach(() => {
    __resetModelScanMockSource();
    setupFetchMock();
  });

  it('V-MP-DRW-01 列表默认占父容器 100% 整宽 (无 PanelGroup 包裹)', async () => {
    const { container } = render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    const list = container.querySelector('[data-testid="models-list-panel"]');
    expect(list).toBeInTheDocument();
    // 列表父容器: h-full overflow-auto p-4 占满父宽 (无 Panel wrapper)
    expect(list).toHaveClass('h-full');
    expect(list).toHaveClass('overflow-auto');
    // PanelGroup 已移除: 不应存在 [data-panel-group] / data-panel-size 标记
    expect(container.querySelector('[data-panel-group]')).toBeNull();
    expect(list?.getAttribute('data-panel-size')).toBeNull();
  });

  it('V-MP-DRW-02 默认不显示详情 (drawer 不可见, translate-x-full 离屏)', async () => {
    const { container } = render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    // drawer 节点存在 (始终渲染, 切换 class 控制可见性)
    const drawer = container.querySelector('[data-testid="model-detail-drawer"]');
    expect(drawer).toBeInTheDocument();
    // 默认 translate-x-full (离屏)
    expect(drawer).toHaveClass('translate-x-full');
    // 详情 panel 内部 testid 不应渲染 (selectedModel=null 时不挂载 ModelDetailPanel)
    expect(container.querySelector('[data-testid="model-detail"]')).toBeNull();
  });

  it('V-MP-DRW-03 点击列表项 → drawer 滑入 + 详情渲染', async () => {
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
    expect(drawer).not.toHaveClass('translate-x-full');
  });

  it('V-MP-DRW-04 关闭按钮 → drawer 滑出 (translate-x-full) + 列表仍占满', async () => {
    const { container } = render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('model-card-mock-001'));
    await waitFor(() => {
      expect(screen.getByTestId('model-detail')).toBeInTheDocument();
    });
    // 关闭按钮在 drawer 顶部 (sticky)
    const closeBtn = screen.getByTestId('close-detail-drawer');
    expect(closeBtn).toBeInTheDocument();
    fireEvent.click(closeBtn);
    await waitFor(() => {
      const drawer = container.querySelector('[data-testid="model-detail-drawer"]');
      expect(drawer).toHaveClass('translate-x-full');
    });
    // 详情内容卸载
    expect(container.querySelector('[data-testid="model-detail"]')).toBeNull();
    // 列表仍然 100% 可见
    const list = container.querySelector('[data-testid="models-list-panel"]');
    expect(list).toBeInTheDocument();
    expect(list).toHaveClass('h-full');
  });

  it('V-MP-DRW-05 drawer 打开时点击其他列表项 → 详情内容更新, drawer 不收起', async () => {
    const { container } = render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    // 1. 打开第一个
    fireEvent.click(screen.getByTestId('model-card-mock-001'));
    await waitFor(() => {
      expect(screen.getByTestId('model-detail')).toBeInTheDocument();
    });
    const drawer1 = container.querySelector('[data-testid="model-detail-drawer"]');
    expect(drawer1).toHaveClass('translate-x-0');
    // 2. 点击第二个列表项 (drawer 仍应保持打开, 内容更新)
    fireEvent.click(screen.getByTestId('model-card-mock-002'));
    await waitFor(() => {
      // 详情仍渲染
      expect(screen.getByTestId('model-detail')).toBeInTheDocument();
    });
    // 3. drawer 仍处于打开状态 (translate-x-0)
    const drawer2 = container.querySelector('[data-testid="model-detail-drawer"]');
    expect(drawer2).toHaveClass('translate-x-0');
    // 4. 详情标题已更新为第二个模型名
    const detailTitle = screen.getByTestId('model-detail-title-wrapper');
    expect(detailTitle.textContent).toContain('绘梦国韵_如梦令');
  });

  it('V-MP-DRW-06 列表外层无 react-resizable-panels Panel wrapper (DOM 干净)', async () => {
    const { container } = render(<ModelsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    });
    // 不应存在拖拽分隔条
    expect(container.querySelector('[data-testid="models-resize-handle"]')).toBeNull();
    // 也不应有拖拽 GripVertical 图标 (ModelsPage.tsx import 已删除)
  });
});
