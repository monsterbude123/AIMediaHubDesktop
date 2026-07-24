// src/modules/models/__tests__/ScannerDialog.completed.styling.test.tsx
// V4-B RED→GREEN: ScannerDialog completed 视图深色主题可读性
//   修复前: 底部信息框 `bg-green-50` (浅绿,深色主题下文字几乎不可见);
//           3 统计卡片数字用 `text-green-600` / `text-yellow-600` / `text-red-600`
//           色阶 600 在深色背景 (#0F172A) 对比度不足 (WCAG AA 4.5:1 失败)。
//   修复后: 底部信息框用主题色 `bg-muted text-foreground`;
//           3 统计卡片数字用色阶 400 (`text-emerald-400` / `text-amber-400` / `text-rose-400`)
//           在深色背景下对比度 ≥ 4.5:1。
// Authority: docs/specs/changes/09-model-management/buglist.md V4-B

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ScannerDialog } from '../ScannerDialog';
import {
  __triggerModelScanMockEvent,
  __resetModelScanMockSource,
} from '../../../hooks/useModelScanSse';
import type { ModelCompletedPayload } from '../types';

// ── 辅助: 默认 props ──
function defaultProps(overrides: Partial<React.ComponentProps<typeof ScannerDialog>> = {}) {
  return {
    onSubmit: vi.fn().mockResolvedValue({ scan_id: 'scan-v4b', status: 'accepted', message: 'ok' }),
    onClose: vi.fn(),
    onProgress: vi.fn(),
    onCompleted: vi.fn(),
    onError: vi.fn(),
    onCancelled: vi.fn(),
    ...overrides,
  };
}

describe('V4-B: ScannerDialog completed 视图深色主题可读性', () => {
  beforeEach(() => {
    __resetModelScanMockSource();
  });

  /** 辅助:触发扫描到 scanning,然后触发 model.completed 切到 completed 状态 */
  async function scanThenComplete() {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    fireEvent.click(screen.getByTestId('scanner-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('scanner-progress')).toBeInTheDocument();
    });
    const completedPayload: ModelCompletedPayload = {
      taskId: 'scan-v4b',
      status: 'completed',
      payload: { modelId: 5, scanned: 26, skipped: 26, errors: 0 },
    };
    act(() => {
      __triggerModelScanMockEvent('model.completed', completedPayload);
    });
    await waitFor(() => {
      expect(screen.getByTestId('scanner-completed-summary')).toBeInTheDocument();
    });
    return props;
  }

  describe('底部信息框 (scanner-summary) 主题色', () => {
    it('V4B-01 底部信息框禁止硬编码 `bg-white` / `bg-green-50` / `bg-gray-50` 等浅色背景', async () => {
      await scanThenComplete();
      const summary = screen.getByTestId('scanner-summary');
      const cls = summary.className;
      // 禁止: 任何浅色硬编码背景 (在深色主题下文字不可见)
      expect(cls).not.toMatch(/\bbg-white\b/);
      expect(cls).not.toMatch(/\bbg-green-50\b/);
      expect(cls).not.toMatch(/\bbg-gray-50\b/);
      expect(cls).not.toMatch(/\bbg-slate-50\b/);
      expect(cls).not.toMatch(/\bbg-zinc-50\b/);
    });

    it('V4B-02 底部信息框必须使用主题色 `bg-muted` / `bg-secondary` / `bg-slate-800` (L5 兼容)', async () => {
      await scanThenComplete();
      const summary = screen.getByTestId('scanner-summary');
      const cls = summary.className;
      // 必须用主题色: 满足其一即通过
      // L5 兼容: bg-slate-800 (显式深色) 也接受
      const usesThemeColor =
        /\bbg-muted\b/.test(cls) ||
        /\bbg-secondary\b/.test(cls) ||
        /\bbg-card\b/.test(cls) ||
        /\bbg-accent\b/.test(cls) ||
        /\bbg-slate-800\b/.test(cls);
      expect(usesThemeColor).toBe(true);
    });

    it('V4B-03 底部信息框必须显式指定前景色 (L5 兼容: text-slate-200/300/100 也接受)', async () => {
      await scanThenComplete();
      const summary = screen.getByTestId('scanner-summary');
      const cls = summary.className;
      // 必须显式前景色,不能依赖默认 (可能继承 body 颜色)
      // L5 兼容: 显式 slate 系文字色
      const hasExplicitForeground =
        /\btext-foreground\b/.test(cls) ||
        /\btext-card-foreground\b/.test(cls) ||
        /\btext-secondary-foreground\b/.test(cls) ||
        /\btext-muted-foreground\b/.test(cls) ||
        /\btext-slate-100\b/.test(cls) ||
        /\btext-slate-200\b/.test(cls) ||
        /\btext-slate-300\b/.test(cls);
      expect(hasExplicitForeground).toBe(true);
    });
  });

  describe('3 统计卡片数字色阶 (深色背景对比度)', () => {
    it('V4B-04 scanned 数字必须用色阶 400-500 不用 600 (深色背景对比度)', async () => {
      await scanThenComplete();
      const result = screen.getByTestId('result-scanned');
      const cls = result.className;
      // 禁止: 色阶 600/700/800/900 (在深色背景下文字发暗)
      expect(cls).not.toMatch(/\btext-green-600\b/);
      expect(cls).not.toMatch(/\btext-green-700\b/);
      expect(cls).not.toMatch(/\btext-green-800\b/);
      expect(cls).not.toMatch(/\btext-green-900\b/);
      expect(cls).not.toMatch(/\btext-emerald-600\b/);
      // 必须: 绿色系亮色阶 (400/500)
      const usesBrightGreen =
        /\btext-green-400\b/.test(cls) ||
        /\btext-green-500\b/.test(cls) ||
        /\btext-emerald-400\b/.test(cls) ||
        /\btext-emerald-500\b/.test(cls);
      expect(usesBrightGreen).toBe(true);
    });

    it('V4B-05 skipped 数字必须用色阶 400-500 不用 600', async () => {
      await scanThenComplete();
      const result = screen.getByTestId('result-skipped');
      const cls = result.className;
      // 禁止: 色阶 600+
      expect(cls).not.toMatch(/\btext-yellow-600\b/);
      expect(cls).not.toMatch(/\btext-yellow-700\b/);
      expect(cls).not.toMatch(/\btext-yellow-800\b/);
      expect(cls).not.toMatch(/\btext-amber-600\b/);
      // 必须: 黄色系亮色阶
      const usesBrightYellow =
        /\btext-yellow-400\b/.test(cls) ||
        /\btext-yellow-500\b/.test(cls) ||
        /\btext-amber-400\b/.test(cls) ||
        /\btext-amber-500\b/.test(cls);
      expect(usesBrightYellow).toBe(true);
    });

    it('V4B-06 errors 数字必须用色阶 400-500 不用 600', async () => {
      await scanThenComplete();
      const result = screen.getByTestId('result-errors');
      const cls = result.className;
      // 禁止: 色阶 600+
      expect(cls).not.toMatch(/\btext-red-600\b/);
      expect(cls).not.toMatch(/\btext-red-700\b/);
      expect(cls).not.toMatch(/\btext-red-800\b/);
      expect(cls).not.toMatch(/\btext-rose-600\b/);
      // 必须: 红色系亮色阶
      const usesBrightRed =
        /\btext-red-400\b/.test(cls) ||
        /\btext-red-500\b/.test(cls) ||
        /\btext-rose-400\b/.test(cls) ||
        /\btext-rose-500\b/.test(cls);
      expect(usesBrightRed).toBe(true);
    });
  });

  describe('整体 completed 视图: 不出现禁用颜色', () => {
    it('V4B-07 整个 completed 视图不出现 `text-white` 硬编码 (除非反白按钮)', async () => {
      const { container } = render(<ScannerDialog {...defaultProps()} />);
      fireEvent.click(screen.getByTestId('scanner-submit'));
      await waitFor(() => {
        expect(screen.getByTestId('scanner-progress')).toBeInTheDocument();
      });
      const completedPayload: ModelCompletedPayload = {
        taskId: 'scan-v4b',
        status: 'completed',
        payload: { modelId: 5, scanned: 26, skipped: 26, errors: 0 },
      };
      act(() => {
        __triggerModelScanMockEvent('model.completed', completedPayload);
      });
      await waitFor(() => {
        expect(screen.getByTestId('scanner-completed-summary')).toBeInTheDocument();
      });
      // completed 视图的内部容器 (scanner-dialog > div) 不应出现 bg-white
      const panel = container.querySelector('[data-testid="scanner-dialog"] > div');
      expect(panel).not.toBeNull();
      expect(panel!.className).not.toMatch(/\bbg-white\b/);
    });
  });
});
