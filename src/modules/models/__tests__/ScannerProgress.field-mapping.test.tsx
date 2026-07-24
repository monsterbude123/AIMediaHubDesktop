// src/modules/models/__tests__/ScannerProgress.field-mapping.test.tsx
// V4-A RED→GREEN: ScannerDialog 必须把 SSE model.progress 的 scanned/total/current_file 字段
//   正确映射到 UI (scanned/total/pct/currentFile),不再读 21 旧接入的 size/downloaded。
//
//   修复前: onProgress(data) 读 data.payload?.size/total, 但 events_sse.rs V4-A 后推
//     { taskId, scanned, total, current_file, status }, 没有 payload 嵌套 → scanned 始终 0/2 0%
//   修复后: 读 (data as any).scanned / (data as any).total / (data as any).current_file → 真实递增
//
// Authority: docs/specs/changes/09-model-management/buglist.md V4-A 缺陷 D
// 添加日期: 2026-07-15

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ScannerDialog } from '../ScannerDialog';
import {
  __triggerModelScanMockEvent,
  __resetModelScanMockSource,
} from '../../../hooks/useModelScanSse';

function defaultProps(overrides: Partial<React.ComponentProps<typeof ScannerDialog>> = {}) {
  return {
    onSubmit: vi.fn().mockResolvedValue({ scan_id: 'scan-v4a-fm', status: 'accepted', message: 'ok' }),
    onClose: vi.fn(),
    onProgress: vi.fn(),
    onCompleted: vi.fn(),
    onError: vi.fn(),
    onCancelled: vi.fn(),
    ...overrides,
  };
}

describe('V4-A: ScannerProgress 字段映射 (scanned/total/current_file 对齐后端 ScannerProgress)', () => {
  beforeEach(() => {
    __resetModelScanMockSource();
  });

  it('V4A-FM-01 progress 事件含 scanned/total/current_file → UI 显示真实递增 (不是 0/2 0%)', async () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    fireEvent.click(screen.getByTestId('scanner-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('scanner-progress')).toBeInTheDocument();
    });

    // V4-A 新 payload: 顶层 scanned/total/current_file (不再嵌套 payload)
    const progressPayload = {
      taskId: 'scan-v4a-fm',
      scanned: 5,
      total: 10,
      current_file: 'a.safetensors',
      status: 'scanning',
    };
    act(() => {
      __triggerModelScanMockEvent('model.progress', progressPayload);
    });

    // 验证: 5/10 + 50%
    await waitFor(() => {
      expect(screen.getByTestId('scanner-progress-text')).toHaveTextContent('5/10');
    });
    expect(screen.getByTestId('scanner-progress-pct')).toHaveTextContent('50%');
    // current_file 渲染到 UI
    expect(screen.getByText(/a\.safetensors/)).toBeInTheDocument();
  });

  it('V4A-FM-02 progress 事件连续推进 → 1/4 → 2/4 → 4/4 (真实递增)', async () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    fireEvent.click(screen.getByTestId('scanner-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('scanner-progress')).toBeInTheDocument();
    });

    const events = [
      { scanned: 1, total: 4, current_file: 'a.safetensors' },
      { scanned: 2, total: 4, current_file: 'b.safetensors' },
      { scanned: 4, total: 4, current_file: 'd.safetensors' },
    ];

    for (const evt of events) {
      act(() => {
        __triggerModelScanMockEvent('model.progress', {
          taskId: 'scan-v4a-fm',
          ...evt,
          status: 'scanning',
        });
      });
      await waitFor(() => {
        expect(screen.getByTestId('scanner-progress-text')).toHaveTextContent(
          `${evt.scanned}/${evt.total}`,
        );
      });
      const expectedPct = Math.round((evt.scanned / evt.total) * 100);
      expect(screen.getByTestId('scanner-progress-pct')).toHaveTextContent(`${expectedPct}%`);
    }
  });

  it('V4A-FM-03 progress 缺字段时 ?? 0 兜底,不抛错', async () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    fireEvent.click(screen.getByTestId('scanner-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('scanner-progress')).toBeInTheDocument();
    });

    // 模拟 SSE 端发了空 payload (边界场景)
    act(() => {
      __triggerModelScanMockEvent('model.progress', {
        taskId: 'scan-v4a-fm',
        status: 'scanning',
      });
    });

    // 应该显示 0/? (因为 total 缺失 → '?', scanned 默认 0)
    await waitFor(() => {
      expect(screen.getByTestId('scanner-progress-text')).toHaveTextContent('0/?');
    });
    expect(screen.getByTestId('scanner-progress-pct')).toHaveTextContent('0%');
  });

  it('V4A-FM-04 onProgress 回调带 scanned/total (供父组件 ModelsPage 显示全局进度)', async () => {
    const props = defaultProps();
    render(<ScannerDialog {...props} />);
    fireEvent.click(screen.getByTestId('scanner-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('scanner-progress')).toBeInTheDocument();
    });

    act(() => {
      __triggerModelScanMockEvent('model.progress', {
        taskId: 'scan-v4a-fm',
        scanned: 7,
        total: 14,
        current_file: 'x.ckpt',
        status: 'scanning',
      });
    });

    await waitFor(() => {
      expect(props.onProgress).toHaveBeenCalled();
    });
    // onProgress 必须传出 ScanProgress { scan_id, scanned, total, current_file, speed? }
    const call = (props.onProgress as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(call.scan_id).toBe('scan-v4a-fm');
    expect(call.scanned).toBe(7);
    expect(call.total).toBe(14);
    expect(call.current_file).toBe('x.ckpt');
  });
});
