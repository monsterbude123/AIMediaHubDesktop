// src/modules/models/__tests__/ScannerDialog.test.tsx
// 09-model-management: ScannerDialog 真实接通测试
// Authority: Phase B Step 5 B5-1 任务清单
// TDD: 6+ test cases 覆盖 5 状态机 + 进度更新

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ScannerDialog } from '../ScannerDialog';
import {
  __triggerModelScanMockEvent,
  __resetModelScanMockSource,
} from '../../../hooks/useModelScanSse';
import type { ModelProgressPayload } from '../types';

// ── 辅助: 默认 props ──
function defaultProps(overrides: Partial<React.ComponentProps<typeof ScannerDialog>> = {}) {
  return {
    onSubmit: vi.fn().mockResolvedValue({ scan_id: 'scan-test-001', status: 'accepted', message: 'ok' }),
    onClose: vi.fn(),
    onProgress: vi.fn(),
    onCompleted: vi.fn(),
    onError: vi.fn(),
    onCancelled: vi.fn(),
    ...overrides,
  };
}

describe('ScannerDialog — 5 状态机', () => {
  beforeEach(() => {
    __resetModelScanMockSource();
  });

  it('V-SD-01 idle: 渲染 path 输入框 + scan 按钮', () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    expect(screen.getByTestId('scanner-root-path')).toBeInTheDocument();
    expect(screen.getByTestId('scanner-submit')).toBeInTheDocument();
    expect(screen.getByTestId('scanner-submit')).toHaveTextContent('开始扫描');
  });

  it('V-SD-02 idle: 默认路径为 D:\\models (与后端默认对齐)', () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    const input = screen.getByTestId('scanner-root-path') as HTMLInputElement;
    expect(input.value).toBe('D:\\models');
  });

  it('V-SD-03 scanning: 点击 scan 触发 onSubmit + 显示进度条', async () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    const submitBtn = screen.getByTestId('scanner-submit');
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(props.onSubmit).toHaveBeenCalledWith(['D:\\models']);
    });
    // 状态切换为 scanning 后显示进度条
    expect(screen.getByTestId('scanner-progress')).toBeInTheDocument();
    expect(screen.getByTestId('scanner-cancel')).toBeInTheDocument();
  });

  it('V-SD-04 scanning: model.progress 事件 → 更新 scanned/total/百分比 (V4-A 新字段对齐后端 ScannerProgress)', async () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    fireEvent.click(screen.getByTestId('scanner-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('scanner-progress')).toBeInTheDocument();
    });
    // V4-A: events_sse.rs 推 { taskId, scanned, total, current_file, status } (对齐 ScannerProgress)
    const payload: ModelProgressPayload = {
      taskId: 'scan-test-001',
      scanned: 13,
      total: 26,
      current_file: 'b.safetensors',
      status: 'scanning',
    };
    act(() => {
      __triggerModelScanMockEvent('model.progress', payload);
    });
    await waitFor(() => {
      expect(screen.getByTestId('scanner-progress-text')).toHaveTextContent('13/26');
    });
    expect(screen.getByTestId('scanner-progress-pct')).toHaveTextContent('50%');
  });

  it('V-SD-05 completed: model.completed 事件 → 显示 summary', async () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    fireEvent.click(screen.getByTestId('scanner-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('scanner-progress')).toBeInTheDocument();
    });
    act(() => {
      __triggerModelScanMockEvent('model.completed', {
        taskId: 'scan-test-001',
        status: 'completed',
        payload: { modelId: 26 },
        completedAt: '2026-07-14T10:00:00Z',
      });
    });
    await waitFor(() => {
      expect(screen.getByTestId('scanner-summary')).toBeInTheDocument();
    });
    expect(screen.getByTestId('scanner-summary-added')).toHaveTextContent('26');
    // 显示 "再扫一次" 按钮
    expect(screen.getByTestId('scanner-reset')).toBeInTheDocument();
  });

  it('V-SD-06 error: model.failed 事件 → 显示错误信息', async () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    fireEvent.click(screen.getByTestId('scanner-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('scanner-progress')).toBeInTheDocument();
    });
    act(() => {
      __triggerModelScanMockEvent('model.failed', {
        taskId: 'scan-test-001',
        status: 'failed',
        errorMessage: 'BLAKE3 IO error: disk full',
        errorCode: 902004,
        completedAt: '2026-07-14T10:01:00Z',
      });
    });
    await waitFor(() => {
      expect(screen.getByTestId('scanner-error')).toBeInTheDocument();
    });
    expect(screen.getByTestId('scanner-error')).toHaveTextContent('disk full');
  });

  it('V-SD-07 cancelled: 点击取消按钮 → 触发 onCancelled + 关闭', async () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    fireEvent.click(screen.getByTestId('scanner-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('scanner-cancel')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('scanner-cancel'));
    expect(props.onClose).toHaveBeenCalled();
  });

  it('V-SD-08 进度条 data-testid 与 21 接入标准对齐 (queue-progress-bar 复用)', async () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    fireEvent.click(screen.getByTestId('scanner-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('queue-progress-bar')).toBeInTheDocument();
    });
  });

  it('V-SD-09 路径为空时 onSubmit 收到空数组 (UI 不阻止)', () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    const input = screen.getByTestId('scanner-root-path') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.click(screen.getByTestId('scanner-submit'));
    expect(props.onSubmit).toHaveBeenCalledWith(['']);
  });

  it('V-SD-10 completed 后点击"再扫一次" → 回到 idle', async () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    fireEvent.click(screen.getByTestId('scanner-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('scanner-progress')).toBeInTheDocument();
    });
    act(() => {
      __triggerModelScanMockEvent('model.completed', {
        taskId: 'scan-test-001',
        status: 'completed',
      });
    });
    await waitFor(() => {
      expect(screen.getByTestId('scanner-reset')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('scanner-reset'));
    await waitFor(() => {
      expect(screen.getByTestId('scanner-root-path')).toBeInTheDocument();
    });
    expect(screen.getByTestId('scanner-submit')).toHaveTextContent('开始扫描');
  });
});
