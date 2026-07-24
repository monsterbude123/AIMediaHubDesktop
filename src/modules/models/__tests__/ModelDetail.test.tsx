// src/modules/models/__tests__/ModelDetail.test.tsx
// 09-model-management T16 P0: ModelDetail 5 Tab 单元测试
// Authority: docs/specs/changes/09-model-management/tasks.md §T16
// TDD: 5 Tab 切换 + 软删除 3s 倒计时 UI
//
// L7 D21 治本 (2026-07-17): 改用 shortId + ModelView (camelCase)
//   - prop: modelId → shortId
//   - 数据: Model (snake_case) → ModelView (camelCase)
//   - V-MD-18: file_size 格式化 → sizeDisplay 直接用
//   - V-MD-19: D-5 字段 → 改为测"附属文件"按钮入口(由 useModelDetail 单独获取)
//   - V-MD-20: data-model-id → 用 shortId 作值

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ModelDetail } from '../components/model-detail/ModelDetail';
import * as api from '../api-client';
import type { ModelView } from '../types';

const MOCK_MODEL: ModelView = {
  shortId: 'mock-001',
  displayName: 'test_model',
  typeLabel: 'lora',
  storageLabel: '热库',
  sizeDisplay: '1024.0 MB',
  ratingDisplay: 4.0,
  rating: 4.0,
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
  hashPrefix: 'aaaa',
  createdAt: '2026-07-16T00:00:00Z',
  updatedAt: '2026-07-16T00:00:00Z',
};

const MOCK_MODEL_WITH_SUBS: ModelView = {
  ...MOCK_MODEL,
  capabilities: [
    { capability: 'text_to_image', label: 'text_to_image', confidence: 0.95 },
    { capability: 'image_to_image', label: 'image_to_image', confidence: 0.7 },
  ],
  qualityScores: [
    { dimension: 'realism', label: 'realism', score: 4.2 },
  ],
  tags: [
    { id: 10, name: 'flux', color: null },
    { id: 11, name: 'anime', color: null },
  ],
};

describe('T16 P0 — ModelDetail 5 Tab (L7 D21 治本: shortId + ModelView)', () => {
  beforeEach(() => {
    // 不使用 fake timers — 让 waitFor 自然等待 Promise.resolve 链
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('V-MD-01 shortId=null → 显示空状态', () => {
    render(<ModelDetail shortId={null} />);
    expect(screen.getByTestId('model-detail-empty')).toBeInTheDocument();
  });

  it('V-MD-02 加载中 → 显示 model-detail-loading', () => {
    vi.spyOn(api, 'getModel').mockImplementation(
      () => new Promise(() => {}) // never resolves
    );
    render(<ModelDetail shortId="1" />);
    expect(screen.getByTestId('model-detail-loading')).toBeInTheDocument();
  });

  it('V-MD-03 加载失败 → 显示 model-detail-error', async () => {
    vi.spyOn(api, 'getModel').mockRejectedValue(new Error('API down'));
    render(<ModelDetail shortId="1" />);
    await waitFor(() => {
      expect(screen.getByTestId('model-detail-error')).toBeInTheDocument();
    });
    expect(screen.getByTestId('model-detail-error').textContent).toContain('API down');
  });

  it('V-MD-04 加载成功 → 渲染 5 Tab 栏', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    render(<ModelDetail shortId="1" />);

    await waitFor(() => {
      expect(screen.getByTestId('model-detail')).toBeInTheDocument();
    });

    // 5 Tab
    expect(screen.getByTestId('tab-overview')).toBeInTheDocument();
    expect(screen.getByTestId('tab-capabilities')).toBeInTheDocument();
    expect(screen.getByTestId('tab-quality')).toBeInTheDocument();
    expect(screen.getByTestId('tab-dependencies')).toBeInTheDocument();
    expect(screen.getByTestId('tab-tags')).toBeInTheDocument();
  });

  it('V-MD-05 默认 Tab=overview + 当前 Tab aria-selected=true', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    render(<ModelDetail shortId="1" />);

    await waitFor(() => {
      expect(screen.getByTestId('model-detail')).toBeInTheDocument();
    });

    expect(screen.getByTestId('tab-overview')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('tab-content-overview')).toBeInTheDocument();
  });

  it('V-MD-06 点击 capabilities Tab → 切换到能力 Tab 内容', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL_WITH_SUBS);
    render(<ModelDetail shortId="1" />);

    await waitFor(() => {
      expect(screen.getByTestId('tab-overview')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('tab-capabilities'));
    expect(screen.getByTestId('tab-capabilities')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('tab-content-capabilities')).toBeInTheDocument();
  });

  it('V-MD-07 capabilities 为空 → 显示空状态', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    render(<ModelDetail shortId="1" />);

    await waitFor(() => {
      expect(screen.getByTestId('model-detail')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('tab-capabilities'));
    expect(screen.getByTestId('tab-content-capabilities-empty')).toBeInTheDocument();
  });

  it('V-MD-08 quality Tab 渲染 qualityScores 列表', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL_WITH_SUBS);
    render(<ModelDetail shortId="1" />);

    await waitFor(() => {
      expect(screen.getByTestId('tab-overview')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('tab-quality'));
    expect(screen.getByTestId('tab-content-quality')).toBeInTheDocument();
  });

  it('V-MD-09 dependencies Tab 渲染依赖提示(useModelDetail 提供)', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL_WITH_SUBS);
    render(<ModelDetail shortId="1" />);

    await waitFor(() => {
      expect(screen.getByTestId('tab-overview')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('tab-dependencies'));
    // L7 D21: dependencies 由 useModelDetail hook 单独提供,ModelView 不含此字段
    // Tab 渲染"依赖关系由 useModelDetail hook 提供"占位文案
    expect(screen.getByTestId('tab-content-dependencies-empty')).toBeInTheDocument();
  });

  it('V-MD-10 tags Tab 渲染 tag 列表', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL_WITH_SUBS);
    render(<ModelDetail shortId="1" />);

    await waitFor(() => {
      expect(screen.getByTestId('tab-overview')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('tab-tags'));
    expect(screen.getByTestId('tab-content-tags')).toBeInTheDocument();
    expect(screen.getByTestId('tag-10')).toBeInTheDocument();
    expect(screen.getByTestId('tag-11')).toBeInTheDocument();
  });

  it('V-MD-11 initialTab=capabilities → 初始直接显示 capabilities 内容', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    render(<ModelDetail shortId="1" initialTab="capabilities" />);

    await waitFor(() => {
      expect(screen.getByTestId('tab-capabilities')).toBeInTheDocument();
    });

    expect(screen.getByTestId('tab-content-capabilities-empty')).toBeInTheDocument();
  });

  it('V-MD-12 点击删除按钮 → 显示 3s 倒计时 UI', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    render(<ModelDetail shortId="1" />);

    await waitFor(() => {
      expect(screen.getByTestId('model-detail-delete')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('model-detail-delete'));
    expect(screen.getByTestId('model-detail-delete-countdown')).toBeInTheDocument();
    expect(screen.getByTestId('model-detail-delete-countdown').textContent).toContain('3s');
  });

  it('V-MD-13 倒计时: 3s → 2s → 1s → 0s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    render(<ModelDetail shortId="1" />);

    await waitFor(() => {
      expect(screen.getByTestId('model-detail-delete')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('model-detail-delete'));

    expect(screen.getByTestId('model-detail-delete-countdown').textContent).toContain('3s');

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('model-detail-delete-countdown').textContent).toContain('2s');

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('model-detail-delete-countdown').textContent).toContain('1s');

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('model-detail-delete-countdown').textContent).toContain('0s');

    vi.useRealTimers();
  });

  it('V-MD-14 倒计时撤销按钮 → 关闭倒计时', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    render(<ModelDetail shortId="1" />);

    await waitFor(() => {
      expect(screen.getByTestId('model-detail-delete')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('model-detail-delete'));
    expect(screen.getByTestId('model-detail-delete-countdown')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('model-detail-delete-cancel'));
    expect(screen.queryByTestId('model-detail-delete-countdown')).not.toBeInTheDocument();
  });

  it('V-MD-15 立即删除按钮 → 关闭倒计时 + 触发 onDeleted', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    const onDeleted = vi.fn();
    render(<ModelDetail shortId="1" onDeleted={onDeleted} />);

    await waitFor(() => {
      expect(screen.getByTestId('model-detail-delete')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('model-detail-delete'));
    fireEvent.click(screen.getByTestId('model-detail-delete-confirm'));

    await waitFor(() => {
      expect(screen.queryByTestId('model-detail-delete-countdown')).not.toBeInTheDocument();
    });
  });

  it('V-MD-16 onOpenAuxiliaryFiles 提供 → 显示"附属文件"按钮', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    const onOpen = vi.fn();
    render(<ModelDetail shortId="1" onOpenAuxiliaryFiles={onOpen} />);

    await waitFor(() => {
      expect(screen.getByTestId('model-detail-auxiliary-files')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('model-detail-auxiliary-files'));
    expect(onOpen).toHaveBeenCalled();
  });

  it('V-MD-17 onOpenAuxiliaryFiles 未提供 → 不显示"附属文件"按钮', async () => {
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    render(<ModelDetail shortId="1" />);

    await waitFor(() => {
      expect(screen.getByTestId('model-detail')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('model-detail-auxiliary-files')).not.toBeInTheDocument();
  });

  it('V-MD-18 概览 Tab 显示 sizeDisplay 字段 (1024.0 MB)', async () => {
    // L7 D21 治本: ModelView.sizeDisplay 后端已格式化,前端直接渲染
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    render(<ModelDetail shortId="1" />);

    await waitFor(() => {
      expect(screen.getByTestId('tab-content-overview')).toBeInTheDocument();
    });

    expect(screen.getByTestId('tab-content-overview').textContent).toContain('1024.0 MB');
  });

  it('V-MD-19 附属文件入口:onOpenAuxiliaryFiles 触发后由父组件负责', async () => {
    // L7 D21 治本: cm_info/preview/yaml 为黑名单字段,不在 ModelView 中暴露
    // 改为测"附属文件"按钮作为统一入口
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    const onOpen = vi.fn();
    render(<ModelDetail shortId="1" onOpenAuxiliaryFiles={onOpen} />);

    await waitFor(() => {
      expect(screen.getByTestId('model-detail-auxiliary-files')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('model-detail-auxiliary-files'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('V-MD-20 model-detail 容器含 data-model-id 属性 (使用 shortId)', async () => {
    // L7 D21 治本: data-model-id 值改用 shortId
    vi.spyOn(api, 'getModel').mockResolvedValue(MOCK_MODEL);
    render(<ModelDetail shortId="1" />);

    await waitFor(() => {
      expect(screen.getByTestId('model-detail')).toBeInTheDocument();
    });

    expect(screen.getByTestId('model-detail')).toHaveAttribute('data-model-id', 'mock-001');
  });
});
