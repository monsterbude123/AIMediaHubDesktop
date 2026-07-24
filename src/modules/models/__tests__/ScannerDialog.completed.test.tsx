// src/modules/models/__tests__/ScannerDialog.completed.test.tsx
// V3-B RED→GREEN: ScannerDialog completed 视图必须显示 3 统计卡片 (扫描/跳过/错误)
//   - 修复前: completed 状态只显示 "扫描完成" 标题 + 关闭/再扫一次按钮,无统计摘要
//   - 修复后: completed 视图加 3 张统计卡片,data-testid 方便 E2E 断言
// Authority: docs/specs/changes/09-model-management/buglist.md V3-B 改进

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
    onSubmit: vi.fn().mockResolvedValue({ scan_id: 'scan-test-v3b', status: 'accepted', message: 'ok' }),
    onClose: vi.fn(),
    onProgress: vi.fn(),
    onCompleted: vi.fn(),
    onError: vi.fn(),
    onCancelled: vi.fn(),
    ...overrides,
  };
}

describe('V3-B: ScannerDialog completed 视图 3 统计卡片', () => {
  beforeEach(() => {
    __resetModelScanMockSource();
  });

  /**
   * 辅助:触发扫描,等到 scanning 状态,然后触发 model.completed SSE 事件
   * 切到 completed 状态
   */
  async function scanThenComplete(props: ReturnType<typeof defaultProps>) {
    render(<ScannerDialog {...props} />);
    fireEvent.click(screen.getByTestId('scanner-submit'));
    // 等待进入 scanning
    await waitFor(() => {
      expect(screen.getByTestId('scanner-progress')).toBeInTheDocument();
    });
  }

  it('V3B-01 completed 视图显示 3 统计卡片 (scanned/skipped/errors)', async () => {
    const props = defaultProps();
    await scanThenComplete(props);
    const completedPayload: ModelCompletedPayload = {
      taskId: 'scan-test-v3b',
      status: 'completed',
      payload: { modelId: 5 },
    };
    act(() => {
      __triggerModelScanMockEvent('model.completed', completedPayload);
    });
    // 切换到 completed 状态
    await waitFor(() => {
      expect(screen.getByTestId('scanner-completed-summary')).toBeInTheDocument();
    });
    expect(screen.getByTestId('result-scanned')).toBeInTheDocument();
    expect(screen.getByTestId('result-skipped')).toBeInTheDocument();
    expect(screen.getByTestId('result-errors')).toBeInTheDocument();
  });

  it('V3B-02 0 文件 + 0 跳过 + 0 错误时,3 个数字显示 0 (V3-B 兜底)', async () => {
    const props = defaultProps();
    await scanThenComplete(props);
    const completedPayload: ModelCompletedPayload = {
      taskId: 'scan-test-v3b',
      status: 'completed',
      payload: { modelId: 0 },
    };
    act(() => {
      __triggerModelScanMockEvent('model.completed', completedPayload);
    });
    await waitFor(() => {
      expect(screen.getByTestId('scanner-completed-summary')).toBeInTheDocument();
    });
    // 3 个数字都应为 0 (后端没发字段时 ?? 0 兜底)
    expect(screen.getByTestId('result-scanned').textContent).toBe('0');
    expect(screen.getByTestId('result-skipped').textContent).toBe('0');
    expect(screen.getByTestId('result-errors').textContent).toBe('0');
  });

  it('V3B-03 后端 payload 含 scanned/skipped/errors 时,3 数字正确显示', async () => {
    const props = defaultProps();
    await scanThenComplete(props);
    // 通过 cast 让测试能传扩展字段(实际后端待补,前端先兼容)
    const completedPayload = {
      taskId: 'scan-test-v3b',
      status: 'completed' as const,
      payload: { modelId: 5, scanned: 26, skipped: 5, errors: 1 },
    };
    act(() => {
      __triggerModelScanMockEvent('model.completed', completedPayload as ModelCompletedPayload);
    });
    await waitFor(() => {
      expect(screen.getByTestId('scanner-completed-summary')).toBeInTheDocument();
    });
    expect(screen.getByTestId('result-scanned').textContent).toBe('26');
    expect(screen.getByTestId('result-skipped').textContent).toBe('5');
    expect(screen.getByTestId('result-errors').textContent).toBe('1');
  });
});
