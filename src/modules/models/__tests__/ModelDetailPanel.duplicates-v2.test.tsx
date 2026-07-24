// src/modules/models/__tests__/ModelDetailPanel.duplicates-v2.test.tsx
// 09-model-management T18 P0: ModelDetailPanel UI/UX 全面优化
// Authority: docs/specs/changes/09-model-management/tasks.md §T18
// TDD: 标题 truncate + 按钮横排 + Tab 网格 + 重复卡 + 空状态友好化
//
// T18 变更清单:
//   - 标题区: h3 truncate + title 属性
//   - 操作按钮: 横向 flex-row gap-1
//   - Tab 栏: grid grid-cols-7 等分
//   - 基础 Tab: 字段 2 列 grid
//   - 能力/质量/依赖/标签 Tab: 友好空状态 (icon + 提示 + CTA)
//   - 重复 hash: 顶部"重复项"小卡片 (含"查看重复"按钮)

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ModelDetailPanel } from '../ModelDetailPanel';
import type { Model } from '../types';

// ── Mock 数据 (snake_case — L8 兼容: ModelDetailPanel 用 @deprecated Model) ──
const MOCK_MODEL_BASE: Model = {
  id: 1,
  name: 'a_very_long_model_name_that_should_be_truncated_xxxxxxxxxxxxx',
  file_path: '/path/to/model.safetensors',
  file_size: 1024 * 1024 * 1024,
  model_type: 'lora',
  model_family: 'sdxl',
  framework: 'safetensors',
  blake3_hash: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
  sha256_hash: null,
  hash_algorithm: 'blake3',
  hash_computed_at: null,
  cm_info_path: null,
  preview_image_path: null,
  yaml_path: null,
  source: 'local_scan',
  storage: 'hot',
  is_archived: false,
  is_favorite: false,
  rating: 4.0,
  description: null,
  lifecycle_state: 'scanned',
  created_at: '2026-07-16T00:00:00Z',
  updated_at: '2026-07-16T00:00:00Z',
};

const noop = async () => {};

describe('T18 P0 — ModelDetailPanel UI/UX 全面优化', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('V-MDP-01 标题 truncate: 长 model name → h3 含 truncate class + title 属性', () => {
    render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
      />
    );
    const heading = screen.getByRole('heading', { level: 3, name: MOCK_MODEL_BASE.name });
    expect(heading).toHaveClass('truncate');
    expect(heading).toHaveAttribute('title', MOCK_MODEL_BASE.name);
  });

  it('V-MDP-02 标题区外层: min-w-0 + flex-1 (允许收缩 + 配合 truncate)', () => {
    const { container } = render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
      />
    );
    // 标题 div 父容器
    const titleWrapper = container.querySelector('[data-testid="model-detail-title-wrapper"]');
    expect(titleWrapper).toBeInTheDocument();
    expect(titleWrapper).toHaveClass('min-w-0');
    expect(titleWrapper).toHaveClass('flex-1');
  });

  it('V-MDP-03 操作按钮: 横向 flex-row gap-1 (无 flex-col)', () => {
    render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
      />
    );
    // 标题 + 操作行的右侧按钮组
    const actions = screen.getByTestId('model-detail-actions');
    expect(actions).toHaveClass('flex');
    expect(actions).toHaveClass('flex-row');
    expect(actions).toHaveClass('gap-1');
    expect(actions).not.toHaveClass('flex-col');
  });

  it('V-MDP-04 同步元数据按钮: 始终显示 (即使未提供 onSyncMetadata 也不报错)', () => {
    render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
        // onSyncMetadata 不传
      />
    );
    // 按钮已存在,内部 onClick 检查 optional
    const btn = screen.getByTestId('btn-sync-metadata');
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn); // 不应抛错
  });

  it('V-MDP-05 Tab 栏: 7 Tab grid grid-cols-7 等分 + 紧凑 padding', () => {
    render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
      />
    );
    const tabBar = screen.getByTestId('model-detail-tab-bar');
    expect(tabBar).toHaveClass('grid');
    expect(tabBar).toHaveClass('grid-cols-7');
    // Tab 文本标签: 基础/能力/质量/依赖/标签/任务/JSON
    expect(screen.getByTestId('tab-基础')).toBeInTheDocument();
    expect(screen.getByTestId('tab-能力')).toBeInTheDocument();
    expect(screen.getByTestId('tab-质量')).toBeInTheDocument();
    expect(screen.getByTestId('tab-依赖')).toBeInTheDocument();
    expect(screen.getByTestId('tab-标签')).toBeInTheDocument();
    expect(screen.getByTestId('tab-任务')).toBeInTheDocument();
    expect(screen.getByTestId('tab-JSON')).toBeInTheDocument();
  });

  it('V-MDP-06 基础 Tab 字段: 2 列 grid (左 label 右 value)', () => {
    const { container } = render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
      />
    );
    // 基础 tab 渲染中 (默认),网格容器存在
    const baseGrid = container.querySelector('[data-testid="base-fields-grid"]');
    expect(baseGrid).toBeInTheDocument();
    expect(baseGrid).toHaveClass('grid');
    expect(baseGrid).toHaveClass('grid-cols-2');
  });

  it('V-MDP-07 能力 Tab: 友好空状态 (icon + 提示 + 副文案) — 不再显示"数据由后端/...提供"', async () => {
    render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
      />
    );
    fireEvent.click(screen.getByTestId('tab-能力'));
    await waitFor(() => {
      expect(screen.getByTestId('capabilities-empty')).toBeInTheDocument();
    });
    const empty = screen.getByTestId('capabilities-empty');
    expect(empty.textContent).toContain('暂无能力数据');
    expect(empty.textContent).toContain('能力数据由扫描时自动识别');
    // 旧"数据由后端/...提供"文案不应出现
    expect(empty.textContent).not.toContain('数据由后端');
  });

  it('V-MDP-08 质量 Tab: 友好空状态 (icon + 提示)', async () => {
    render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
      />
    );
    fireEvent.click(screen.getByTestId('tab-质量'));
    await waitFor(() => {
      expect(screen.getByTestId('quality-empty')).toBeInTheDocument();
    });
    const empty = screen.getByTestId('quality-empty');
    expect(empty.textContent).toContain('暂无质量评分');
    // 不再使用 MOCK 占位文案 "由后端/...提供" 那种悬空接口说明
    expect(empty.textContent).not.toContain('/api/v1/models');
  });

  it('V-MDP-09 依赖 Tab: 友好空状态 + 顶部"打开依赖图管理"按钮', async () => {
    render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
      />
    );
    fireEvent.click(screen.getByTestId('tab-依赖'));
    await waitFor(() => {
      expect(screen.getByTestId('dependencies-empty')).toBeInTheDocument();
    });
    const empty = screen.getByTestId('dependencies-empty');
    expect(empty.textContent).toContain('暂无依赖关系');
    // 打开依赖图管理按钮始终在顶部
    expect(screen.getByTestId('btn-open-dependency-graph')).toBeInTheDocument();
  });

  it('V-MDP-10 标签 Tab: 友好空状态 + "+ 管理标签" CTA', async () => {
    render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
      />
    );
    fireEvent.click(screen.getByTestId('tab-标签'));
    await waitFor(() => {
      expect(screen.getByTestId('tags-empty')).toBeInTheDocument();
    });
    const empty = screen.getByTestId('tags-empty');
    expect(empty.textContent).toContain('暂无标签');
    // "+ 管理标签" 按钮高亮
    expect(screen.getByTestId('btn-open-tag-management')).toBeInTheDocument();
  });

  it('V-MDP-11 重复项卡片: 提供 duplicateGroups → 基础 Tab 顶部显示卡片 + 列表', () => {
    const dupGroups = [
      {
        hash: 'abcdef123456',
        hash_algo: 'blake3' as const,
        hash_prefix: 'abcdef123456', // 匹配 MOCK_MODEL_BASE.blake3_hash 前 12 位
        count: 2,
        total_size_bytes: 2048,
        models: [
          {
            id: 1,
            name: 'a',
            file_path: '/path/a.safetensors',
            file_size: 1024,
            created_at: '2026-07-16T00:00:00Z',
            rating: 4.0,
            is_favorite: false,
          },
          {
            id: 2,
            name: 'b',
            file_path: '/path/b.safetensors',
            file_size: 1024,
            created_at: '2026-07-16T00:00:00Z',
            rating: 3.0,
            is_favorite: true,
          },
        ],
      },
    ];
    render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
        duplicateGroups={dupGroups}
      />
    );
    // 默认基础 Tab → 顶部显示重复卡
    const dupeCard = screen.getByTestId('duplicate-group-card');
    expect(dupeCard).toBeInTheDocument();
    expect(dupeCard.textContent).toContain('该模型存在 1 个重复');
    // "查看重复" 按钮
    const expandBtn = screen.getByTestId('btn-view-duplicates');
    expect(expandBtn).toBeInTheDocument();
    fireEvent.click(expandBtn);
    // 展开后显示具体模型(id 2 是另一份副本)
    expect(screen.getByTestId('duplicate-model-2')).toBeInTheDocument();
  });

  it('V-MDP-12 重复项卡片: 不传 duplicateGroups → 不显示', () => {
    render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
        // duplicateGroups 不传
      />
    );
    expect(screen.queryByTestId('duplicate-group-card')).not.toBeInTheDocument();
  });

  it('V-MDP-13 重复项卡片: 黄色边框 (border-amber) + 实色背景', () => {
    // MOCK_MODEL_BASE.blake3_hash 前 12 位 = 'abcdef123456',与 hash_prefix 对齐
    const dupGroups = [
      {
        hash: 'abcdef123456',
        hash_algo: 'blake3' as const,
        hash_prefix: 'abcdef123456',
        count: 2,
        total_size_bytes: 1024,
        models: [],
      },
    ];
    render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
        duplicateGroups={dupGroups}
      />
    );
    const dupeCard = screen.getByTestId('duplicate-group-card');
    expect(dupeCard.className).toMatch(/amber/);
  });

  it('V-MDP-14 hash 显示 16 位 + Copy 按钮 (已存在, 仍工作)', () => {
    render(
      <ModelDetailPanel
        model={MOCK_MODEL_BASE}
        onPatchModel={noop}
        onPatchAux={noop}
        onOpenTagManagement={noop}
        onOpenDependencyGraph={noop}
        onArchive={noop}
        onRestore={noop}
      />
    );
    const hashCell = screen.getByTestId('hash-cell');
    expect(hashCell).toBeInTheDocument();
    expect(hashCell.textContent).toContain('abcdef1234567890'); // 前 16 位
    // 完整 hash 通过 title 属性展示
    expect(hashCell).toHaveAttribute('title', MOCK_MODEL_BASE.blake3_hash);
  });
});
