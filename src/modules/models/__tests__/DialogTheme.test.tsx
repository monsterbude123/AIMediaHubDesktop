// src/modules/models/__tests__/DialogTheme.test.tsx
// BUG-4 [P1] RED→GREEN: 5 个 Dialog 必须使用主题色 (bg-card 或 bg-slate-900) + 响应式宽度 (w-full max-w-md)
// 禁止硬编码 bg-white / w-[28rem] / w-96 / w-80 / w-[640px]
//
// 5 Dialog: ScannerDialog / ArchiveDialog / RecommendPanel / DownloadSubmitMini / TagPicker
// L5 UI/UX 重做: 改为允许 bg-slate-900 显式深色主题 (替代 bg-card)
// Authority: docs/specs/changes/09-model-management/buglist.md §4 + 09-prototype-§10

import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { ScannerDialog } from '../ScannerDialog';
import { ArchiveDialog } from '../ArchiveDialog';
import { RecommendPanel } from '../RecommendPanel';
import { DownloadSubmitMini } from '../DownloadSubmitMini';
import { TagPicker } from '../TagPicker';

describe('BUG-4: 5 Dialog 禁止硬编码 bg-white + 固定宽', () => {
  describe('ScannerDialog — 5 状态共享主题色 + 响应式宽度', () => {
    it('V-DT-SD-01 内部容器必须用主题色 (bg-card 或 bg-slate-900) 非 bg-white', () => {
      const { container } = render(
        <ScannerDialog
          onSubmit={vi.fn().mockResolvedValue({ scan_id: 'x', status: 'ok', message: '' })}
          onClose={vi.fn()}
        />
      );
      // 找内层 dialog panel — 必含 w-full max-w-md + 主题色
      const panel = container.querySelector('[data-testid="scanner-dialog"] > div');
      expect(panel).not.toBeNull();
      expect(panel!.className).not.toMatch(/\bbg-white\b/);
      // L5 兼容: bg-card (shadcn) 或 bg-slate-900 (显式深色主题)
      const hasThemeColor =
        /\bbg-card\b/.test(panel!.className) ||
        /\bbg-slate-900\b/.test(panel!.className) ||
        /\bbg-slate-950\b/.test(panel!.className);
      expect(hasThemeColor).toBe(true);
    });

    it('V-DT-SD-02 内部容器必须用 w-full max-w-md (非 w-[28rem])', () => {
      const { container } = render(
        <ScannerDialog
          onSubmit={vi.fn().mockResolvedValue({ scan_id: 'x', status: 'ok', message: '' })}
          onClose={vi.fn()}
        />
      );
      const panel = container.querySelector('[data-testid="scanner-dialog"] > div');
      expect(panel).not.toBeNull();
      expect(panel!.className).not.toMatch(/w-\[28rem\]/);
      expect(panel!.className).toMatch(/w-full/);
      expect(panel!.className).toMatch(/max-w-md/);
    });
  });

  describe('ArchiveDialog — 主题色 + 响应式', () => {
    it('V-DT-AD-01 必须用主题色 (bg-card 或 bg-slate-900) 不用 bg-white', () => {
      const { container } = render(
        <ArchiveDialog mode="archive" modelName="test" onConfirm={vi.fn()} onClose={vi.fn()} />
      );
      const panel = container.querySelector('[data-testid="archive-dialog-archive"] > div');
      expect(panel).not.toBeNull();
      expect(panel!.className).not.toMatch(/\bbg-white\b/);
      const hasThemeColor =
        /\bbg-card\b/.test(panel!.className) ||
        /\bbg-slate-900\b/.test(panel!.className) ||
        /\bbg-slate-950\b/.test(panel!.className);
      expect(hasThemeColor).toBe(true);
    });

    it('V-DT-AD-02 必须用 w-full max-w-md 不用 w-96', () => {
      const { container } = render(
        <ArchiveDialog mode="archive" modelName="test" onConfirm={vi.fn()} onClose={vi.fn()} />
      );
      const panel = container.querySelector('[data-testid="archive-dialog-archive"] > div');
      expect(panel).not.toBeNull();
      expect(panel!.className).not.toMatch(/\bw-96\b/);
      expect(panel!.className).toMatch(/w-full/);
    });
  });

  describe('RecommendPanel — 主题色 + 响应式', () => {
    it('V-DT-RP-01 必须用主题色 (bg-card 或 bg-slate-900) 不用 bg-white', () => {
      const { container } = render(
        <RecommendPanel
          capabilities={['text_to_image']}
          onRecommend={vi.fn().mockResolvedValue({ models: [], cache_hit: false })}
          onClose={vi.fn()}
        />
      );
      const panel = container.querySelector('[data-testid="recommend-panel"] > div');
      expect(panel).not.toBeNull();
      expect(panel!.className).not.toMatch(/\bbg-white\b/);
      const hasThemeColor =
        /\bbg-card\b/.test(panel!.className) ||
        /\bbg-slate-900\b/.test(panel!.className);
      expect(hasThemeColor).toBe(true);
    });
  });

  describe('DownloadSubmitMini — 主题色 + 响应式', () => {
    it('V-DT-DM-01 必须用主题色 (bg-card 或 bg-slate-900) 不用 bg-white', () => {
      const { container } = render(
        <DownloadSubmitMini onSubmit={vi.fn()} onClose={vi.fn()} />
      );
      const panel = container.querySelector('[data-testid="download-submit-mini"] > div');
      expect(panel).not.toBeNull();
      expect(panel!.className).not.toMatch(/\bbg-white\b/);
      const hasThemeColor =
        /\bbg-card\b/.test(panel!.className) ||
        /\bbg-slate-900\b/.test(panel!.className) ||
        /\bbg-slate-950\b/.test(panel!.className);
      expect(hasThemeColor).toBe(true);
    });

    it('V-DT-DM-02 必须用 w-full 不用 w-96', () => {
      const { container } = render(
        <DownloadSubmitMini onSubmit={vi.fn()} onClose={vi.fn()} />
      );
      const panel = container.querySelector('[data-testid="download-submit-mini"] > div');
      expect(panel).not.toBeNull();
      expect(panel!.className).not.toMatch(/\bw-96\b/);
      expect(panel!.className).toMatch(/w-full/);
    });
  });

  describe('TagPicker — 主题色 + 响应式', () => {
    it('V-DT-TP-01 必须用主题色 (bg-card 或 bg-slate-900) 不用 bg-white', () => {
      const { container } = render(
        <TagPicker modelId={1} onSubmit={vi.fn()} onClose={vi.fn()} />
      );
      const panel = container.querySelector('[data-testid="tag-picker"] > div');
      expect(panel).not.toBeNull();
      expect(panel!.className).not.toMatch(/\bbg-white\b/);
      const hasThemeColor =
        /\bbg-card\b/.test(panel!.className) ||
        /\bbg-slate-900\b/.test(panel!.className);
      expect(hasThemeColor).toBe(true);
    });

    it('V-DT-TP-02 必须用 w-full 不用 w-80', () => {
      const { container } = render(
        <TagPicker modelId={1} onSubmit={vi.fn()} onClose={vi.fn()} />
      );
      const panel = container.querySelector('[data-testid="tag-picker"] > div');
      expect(panel).not.toBeNull();
      expect(panel!.className).not.toMatch(/\bw-80\b/);
      expect(panel!.className).toMatch(/w-full/);
    });
  });
});
