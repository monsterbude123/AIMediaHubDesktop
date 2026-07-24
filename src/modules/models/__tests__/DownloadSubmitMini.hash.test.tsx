// src/modules/models/__tests__/DownloadSubmitMini.hash.test.tsx
// T21 (2026-07-19): DownloadSubmitMini 双模式 (URL / Hash) 测试
//   - 8 个 BDD 场景覆盖 tab 切换 / hash 校验 / 算法选择 / 提交参数
//   - 校验规则: 64 字符 + 仅 hex 字符 (大小写均接受)
//   - onSubmit payload 改为 discriminated union (DownloadPayload)
//
// Authority: task description T21 + docs/specs/changes/09-model-management/specs/c7-ecosystem

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DownloadSubmitMini } from '../DownloadSubmitMini';

const SHA256_SAMPLE = '83E41E6EB611F401696047925FEA73E605911FB15B45C41316DB5AAA5ECE5D38';
const BLAKE3_SAMPLE = 'E7451A49AFB72603E6DF5FE82990CACC651CC2EC05B950DD6650DE914F3F49E9';

describe('T21: DownloadSubmitMini — 双模式 (URL / Hash)', () => {
  let onSubmit: ReturnType<typeof vi.fn>;
  let onClose: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    // T23-B: onSubmit 现在返回 task_id (string | undefined)
    onSubmit = vi.fn().mockResolvedValue('task-hash-mode-001');
    onClose = vi.fn();
  });

  describe('URL 模式 (default)', () => {
    it('V-DSM-H-01 默认显示「URL 下载」tab', () => {
      render(<DownloadSubmitMini onSubmit={onSubmit} onClose={onClose} />);
      // 顶部 2 个 tab 按钮
      const urlTab = screen.getByTestId('download-tab-url');
      const hashTab = screen.getByTestId('download-tab-hash');
      expect(urlTab).toBeTruthy();
      expect(hashTab).toBeTruthy();
      // URL tab 应为激活状态
      expect(urlTab.getAttribute('aria-selected')).toBe('true');
      // URL 输入框应可见
      expect(screen.getByTestId('download-url-input')).toBeTruthy();
    });

    it('V-DSM-H-08 提交 URL 模式 → onSubmit 收到 { mode: "url", url }', async () => {
      render(<DownloadSubmitMini onSubmit={onSubmit} onClose={onClose} />);
      const input = screen.getByTestId('download-url-input') as HTMLInputElement;
      fireEvent.change(input, {
        target: { value: 'https://civitai.com/api/download/models/12345' },
      });
      const submit = screen.getByTestId('download-submit') as HTMLButtonElement;
      expect(submit.disabled).toBe(false);
      fireEvent.click(submit);
      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledTimes(1);
      });
      expect(onSubmit).toHaveBeenCalledWith({
        mode: 'url',
        url: 'https://civitai.com/api/download/models/12345',
      });
    });
  });

  describe('Hash 模式', () => {
    it('V-DSM-H-02 切换到「Hash 下载」显示 hash 输入框 + 算法下拉', () => {
      render(<DownloadSubmitMini onSubmit={onSubmit} onClose={onClose} />);
      const hashTab = screen.getByTestId('download-tab-hash');
      fireEvent.click(hashTab);
      // hash 输入框 + 算法下拉应可见
      expect(screen.getByTestId('download-hash-input')).toBeTruthy();
      expect(screen.getByTestId('download-algorithm-select')).toBeTruthy();
      // URL 输入框应被隐藏
      expect(screen.queryByTestId('download-url-input')).toBeNull();
    });

    it('V-DSM-H-03 hash 64 hex → ✅; 不足 64 → ❌ + 错误文案', async () => {
      render(<DownloadSubmitMini onSubmit={onSubmit} onClose={onClose} />);
      fireEvent.click(screen.getByTestId('download-tab-hash'));
      const input = screen.getByTestId('download-hash-input') as HTMLInputElement;
      // 输入不足 64 字符
      fireEvent.change(input, { target: { value: 'abc' } });
      await waitFor(() => {
        const status = screen.getByTestId('download-hash-status');
        expect(status.getAttribute('data-valid')).toBe('false');
        const err = screen.getByTestId('download-hash-error');
        expect(err.textContent).toMatch(/64/);
      });
      // 输入 64 hex (sha256 sample)
      fireEvent.change(input, { target: { value: SHA256_SAMPLE } });
      await waitFor(() => {
        const status = screen.getByTestId('download-hash-status');
        expect(status.getAttribute('data-valid')).toBe('true');
      });
    });

    it('V-DSM-H-04 hash 全大写 hex → 接受 (与规范一致)', async () => {
      render(<DownloadSubmitMini onSubmit={onSubmit} onClose={onClose} />);
      fireEvent.click(screen.getByTestId('download-tab-hash'));
      const input = screen.getByTestId('download-hash-input') as HTMLInputElement;
      // BLAKE3_SAMPLE 是大写; 也应被接受
      fireEvent.change(input, { target: { value: BLAKE3_SAMPLE } });
      await waitFor(() => {
        const status = screen.getByTestId('download-hash-status');
        expect(status.getAttribute('data-valid')).toBe('true');
      });
    });

    it('V-DSM-H-05 选 sha256 + 64 hex → 提交按钮 enable', async () => {
      render(<DownloadSubmitMini onSubmit={onSubmit} onClose={onClose} />);
      fireEvent.click(screen.getByTestId('download-tab-hash'));
      // 默认 algorithm 应该是 sha256 (first option)
      const input = screen.getByTestId('download-hash-input') as HTMLInputElement;
      const select = screen.getByTestId('download-algorithm-select') as HTMLSelectElement;
      fireEvent.change(input, { target: { value: SHA256_SAMPLE } });
      fireEvent.change(select, { target: { value: 'sha256' } });
      const submit = screen.getByTestId('download-submit') as HTMLButtonElement;
      await waitFor(() => {
        expect(submit.disabled).toBe(false);
      });
    });

    it('V-DSM-H-06 选 blake3 + 64 hex → 提交按钮 enable', async () => {
      render(<DownloadSubmitMini onSubmit={onSubmit} onClose={onClose} />);
      fireEvent.click(screen.getByTestId('download-tab-hash'));
      const input = screen.getByTestId('download-hash-input') as HTMLInputElement;
      const select = screen.getByTestId('download-algorithm-select') as HTMLSelectElement;
      fireEvent.change(input, { target: { value: BLAKE3_SAMPLE } });
      fireEvent.change(select, { target: { value: 'blake3' } });
      const submit = screen.getByTestId('download-submit') as HTMLButtonElement;
      await waitFor(() => {
        expect(submit.disabled).toBe(false);
      });
    });

    it('V-DSM-H-07 提交 hash 模式 → onSubmit 收到 { mode: "hash", hash, algorithm }', async () => {
      render(<DownloadSubmitMini onSubmit={onSubmit} onClose={onClose} />);
      fireEvent.click(screen.getByTestId('download-tab-hash'));
      const input = screen.getByTestId('download-hash-input') as HTMLInputElement;
      const select = screen.getByTestId('download-algorithm-select') as HTMLSelectElement;
      fireEvent.change(input, { target: { value: BLAKE3_SAMPLE } });
      fireEvent.change(select, { target: { value: 'blake3' } });
      const submit = screen.getByTestId('download-submit') as HTMLButtonElement;
      fireEvent.click(submit);
      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledTimes(1);
      });
      expect(onSubmit).toHaveBeenCalledWith({
        mode: 'hash',
        hash: BLAKE3_SAMPLE,
        algorithm: 'blake3',
      });
    });
  });
});
