// src/modules/models/__tests__/DownloadSubmitMini.feedback.test.tsx
// T23-B: DownloadSubmitMini 提交后反馈 (success 状态) 测试
//   - 提交后显示 "任务已提交" 成功状态
//   - 显示 task_id 前 8 位
//   - "查看进度" 按钮跳到 #top-task-status-bar
//   - "关闭" 按钮调 onClose
//
// onSubmit 签名变更: (payload: DownloadPayload) => Promise<string> (返回 task_id)
//
// Authority: T23-B 任务描述

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DownloadSubmitMini } from '../DownloadSubmitMini';

const SHA256_SAMPLE = '83E41E6EB611F401696047925FEA73E605911FB15B45C41316DB5AAA5ECE5D38';

describe('T23-B: DownloadSubmitMini — 提交后成功反馈', () => {
  let onSubmit: ReturnType<typeof vi.fn>;
  let onClose: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    onSubmit = vi.fn();
    onClose = vi.fn();
  });

  it('t23b_feedback_after_submit: mock submitDownload 返回 task_id → 显示"任务已提交"信息', async () => {
    // T23-B: onSubmit 现在返回 Promise<string> (task_id)
    onSubmit.mockResolvedValue('task-001-abcdef-1234567890');
    render(<DownloadSubmitMini onSubmit={onSubmit} onClose={onClose} />);

    // 输入 URL
    const input = screen.getByTestId('download-url-input') as HTMLInputElement;
    fireEvent.change(input, {
      target: { value: 'https://civitai.com/api/download/models/12345' },
    });
    // 提交
    const submit = screen.getByTestId('download-submit') as HTMLButtonElement;
    fireEvent.click(submit);

    // 等待 success 状态显示
    await waitFor(() => {
      expect(screen.getByTestId('download-feedback-success')).toBeInTheDocument();
    });
    // task_id 前 8 位 = "task-001"
    expect(screen.getByTestId('download-feedback-task-id').textContent).toContain('task-001');
    // 文案
    expect(screen.getByTestId('download-feedback-message').textContent).toMatch(/已加入队列|已提交/);
  });

  it('t23b_feedback_dismiss_manually: "关闭"按钮调 onClose', async () => {
    onSubmit.mockResolvedValue('task-002-xyz');
    render(<DownloadSubmitMini onSubmit={onSubmit} onClose={onClose} />);

    const input = screen.getByTestId('download-url-input') as HTMLInputElement;
    fireEvent.change(input, {
      target: { value: 'https://civitai.com/api/download/models/67890' },
    });
    fireEvent.click(screen.getByTestId('download-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('download-feedback-success')).toBeInTheDocument();
    });

    const closeBtn = screen.getByTestId('download-feedback-close');
    expect(closeBtn).toBeInTheDocument();
    fireEvent.click(closeBtn);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('t23b_feedback_view_progress: "查看进度"按钮跳到 #top-task-status-bar', async () => {
    onSubmit.mockResolvedValue('task-003-abc');
    render(<DownloadSubmitMini onSubmit={onSubmit} onClose={onClose} />);

    const input = screen.getByTestId('download-url-input') as HTMLInputElement;
    fireEvent.change(input, {
      target: { value: 'https://civitai.com/api/download/models/99999' },
    });
    fireEvent.click(screen.getByTestId('download-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('download-feedback-success')).toBeInTheDocument();
    });

    const viewBtn = screen.getByTestId('download-feedback-view-progress');
    expect(viewBtn).toBeInTheDocument();
    // 链接指向 #top-task-status-bar
    expect(viewBtn.getAttribute('href')).toBe('#top-task-status-bar');
  });

  it('t23b_feedback_hash_mode: Hash 模式提交也显示 success 反馈', async () => {
    onSubmit.mockResolvedValue('task-004-hash-xyz');
    render(<DownloadSubmitMini onSubmit={onSubmit} onClose={onClose} />);

    // 切到 Hash tab
    fireEvent.click(screen.getByTestId('download-tab-hash'));
    const hashInput = screen.getByTestId('download-hash-input') as HTMLInputElement;
    fireEvent.change(hashInput, { target: { value: SHA256_SAMPLE } });

    fireEvent.click(screen.getByTestId('download-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('download-feedback-success')).toBeInTheDocument();
    });
    expect(screen.getByTestId('download-feedback-task-id').textContent).toContain('task-004');
  });

  it('t23b_feedback_submission_error: 提交失败 → 仍显示表单 + 错误信息 (不进入 success 状态)', async () => {
    onSubmit.mockRejectedValue(new Error('网络错误'));
    render(<DownloadSubmitMini onSubmit={onSubmit} onClose={onClose} />);

    const input = screen.getByTestId('download-url-input') as HTMLInputElement;
    fireEvent.change(input, {
      target: { value: 'https://civitai.com/api/download/models/12345' },
    });
    fireEvent.click(screen.getByTestId('download-submit'));

    // 错误状态: 表单仍可见, success 反馈不显示
    await waitFor(() => {
      expect(screen.getByTestId('download-feedback-error')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('download-feedback-success')).toBeNull();
    // 表单 input 仍可见
    expect(screen.getByTestId('download-url-input')).toBeInTheDocument();
  });
});
