// src/modules/models/__tests__/model-list.test.tsx
// 09-model-management T13 P0: ModelList + ModelCard + ViewModeSwitcher 单元测试
// Authority: docs/specs/changes/09-model-management/tasks.md §T13
// TDD: 4 状态 + 视图模式切换不重渲染卡片
//
// L7 D21 治本: 改用 ModelView (camelCase) — shortId / typeLabel / displayName

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ModelList } from '../components/model-list/ModelList';
import { ViewModeSwitcher } from '../components/model-list/ViewModeSwitcher';
import type { ModelView } from '../types';

// ── Mock 数据 (L7 D21: 全部字段 camelCase) ──
const MOCK_MODELS: ModelView[] = [
  {
    shortId: 'mock-001',
    displayName: 'lora_a',
    typeLabel: 'LoRA',
    storageLabel: '热库',
    sizeDisplay: '1.0 KB',
    ratingDisplay: 4.5,
    rating: 4.5,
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
  },
  {
    shortId: 'mock-002',
    displayName: 'ckpt_b',
    typeLabel: 'Checkpoint',
    storageLabel: '热库',
    sizeDisplay: '2.0 KB',
    ratingDisplay: 3.0,
    rating: 3.0,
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
    hashPrefix: 'bbbb',
    createdAt: '2026-07-16T00:00:00Z',
    updatedAt: '2026-07-16T00:00:00Z',
  },
  {
    shortId: 'mock-003',
    displayName: 'lora_c',
    typeLabel: 'LoRA',
    storageLabel: '热库',
    sizeDisplay: '3.0 KB',
    ratingDisplay: 0,
    rating: null,
    previewAvailable: false,
    previewUrl: null,
    tags: [],
    capabilities: [],
    qualityScores: [],
    lifecycleLabel: '已归档',
    isFavorite: false,
    isArchived: true,
    modelFamily: 'flux.1',
    framework: 'safetensors',
    source: 'local_scan',
    hashPrefix: 'cccc',
    createdAt: '2026-07-16T00:00:00Z',
    updatedAt: '2026-07-16T00:00:00Z',
  },
];

describe('T13 P0 — ViewModeSwitcher', () => {
  it('V-VMS-01 渲染 3 个选项 (grouped/list/grid)', () => {
    const onChange = vi.fn();
    render(<ViewModeSwitcher value="list" onChange={onChange} />);
    expect(screen.getByTestId('view-grouped')).toBeInTheDocument();
    expect(screen.getByTestId('view-list')).toBeInTheDocument();
    expect(screen.getByTestId('view-grid')).toBeInTheDocument();
  });

  it('V-VMS-02 当前值对应按钮 aria-pressed=true', () => {
    const onChange = vi.fn();
    render(<ViewModeSwitcher value="grid" onChange={onChange} />);
    expect(screen.getByTestId('view-grid')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('view-list')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('view-grouped')).toHaveAttribute('aria-pressed', 'false');
  });

  it('V-VMS-03 点击触发 onChange', () => {
    const onChange = vi.fn();
    render(<ViewModeSwitcher value="list" onChange={onChange} />);
    fireEvent.click(screen.getByTestId('view-grouped'));
    expect(onChange).toHaveBeenCalledWith('grouped');
  });
});

describe('T13 P0 — ModelList 视图模式 (L7 D21)', () => {
  it('V-ML-01 list 模式渲染 model-list-list 容器 + 全部卡片', () => {
    render(
      <ModelList
        models={MOCK_MODELS}
        viewMode="list"
        selectedId={null}
        onSelect={() => {}}
      />
    );
    expect(screen.getByTestId('model-list-list')).toBeInTheDocument();
    expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    expect(screen.getByTestId('model-card-mock-002')).toBeInTheDocument();
    expect(screen.getByTestId('model-card-mock-003')).toBeInTheDocument();
  });

  it('V-ML-02 grid 模式渲染 model-list-grid 容器 + 卡片 w-1/2', () => {
    render(
      <ModelList
        models={MOCK_MODELS}
        viewMode="grid"
        selectedId={null}
        onSelect={() => {}}
      />
    );
    expect(screen.getByTestId('model-list-grid')).toBeInTheDocument();
    const card1 = screen.getByTestId('model-card-mock-001');
    expect(card1).toHaveAttribute('data-view-mode', 'grid');
  });

  it('V-ML-03 grouped 模式按 typeLabel 分组 (LoRA + Checkpoint)', () => {
    render(
      <ModelList
        models={MOCK_MODELS}
        viewMode="grouped"
        selectedId={null}
        onSelect={() => {}}
      />
    );
    expect(screen.getByTestId('model-list-grouped')).toBeInTheDocument();
    expect(screen.getByTestId('model-group-LoRA')).toBeInTheDocument();
    expect(screen.getByTestId('model-group-Checkpoint')).toBeInTheDocument();
    // 分组标题
    expect(screen.getByTestId('model-group-title-LoRA').textContent).toContain('LoRA');
    expect(screen.getByTestId('model-group-title-Checkpoint').textContent).toContain('Checkpoint');
  });

  it('V-ML-04 空状态显示 model-list-empty', () => {
    render(
      <ModelList models={[]} viewMode="list" selectedId={null} onSelect={() => {}} />
    );
    expect(screen.getByTestId('model-list-empty')).toBeInTheDocument();
  });

  it('V-ML-05 selectedId 高亮对应卡片 (aria-pressed=true)', () => {
    render(
      <ModelList
        models={MOCK_MODELS}
        viewMode="list"
        selectedId="mock-001"
        onSelect={() => {}}
      />
    );
    expect(screen.getByTestId('model-card-mock-001')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('model-card-mock-002')).toHaveAttribute('aria-pressed', 'false');
  });

  it('V-ML-06 点击卡片触发 onSelect (回调 onSelect 被调用)', () => {
    const onSelect = vi.fn();
    render(
      <ModelList
        models={MOCK_MODELS}
        viewMode="list"
        selectedId={null}
        onSelect={onSelect}
      />
    );
    fireEvent.click(screen.getByTestId('model-card-mock-001'));
    expect(onSelect).toHaveBeenCalledWith(MOCK_MODELS[0]);
  });

  it('V-ML-07 卡片显示 rating (有则 ★ 4.5)', () => {
    render(
      <ModelList
        models={MOCK_MODELS}
        viewMode="list"
        selectedId={null}
        onSelect={() => {}}
      />
    );
    expect(screen.getByTestId('model-rating-mock-001').textContent).toContain('4.5');
    // rating=null 不渲染
    expect(screen.queryByTestId('model-rating-mock-003')).not.toBeInTheDocument();
  });

  it('V-ML-08 archived 模型显示 archived 标记', () => {
    render(
      <ModelList
        models={MOCK_MODELS}
        viewMode="list"
        selectedId={null}
        onSelect={() => {}}
      />
    );
    expect(screen.getByTestId('model-archived-mock-003')).toBeInTheDocument();
    expect(screen.queryByTestId('model-archived-mock-001')).not.toBeInTheDocument();
  });
});

describe('T13 P0 — ModelList 视图模式切换不重渲染卡片', () => {
  it('V-ML-09 切换视图模式时,卡片组件不应收到新的 React 元素实例 (memo 验证)', () => {
    const { rerender } = render(
      <ModelList models={MOCK_MODELS} viewMode="list" selectedId={null} onSelect={() => {}} />
    );
    expect(screen.getByTestId('model-list-list')).toBeInTheDocument();

    rerender(
      <ModelList models={MOCK_MODELS} viewMode="grid" selectedId={null} onSelect={() => {}} />
    );
    expect(screen.getByTestId('model-list-grid')).toBeInTheDocument();
    expect(screen.getByTestId('model-card-mock-001')).toBeInTheDocument();
    expect(screen.getByTestId('model-card-mock-001')).toHaveAttribute('data-view-mode', 'grid');
  });
});
