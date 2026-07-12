// src/components/bottom-panel/queue/__tests__/QueueRow.test.tsx
// 16-bottom-panel-queue: QueueRow 行组件测试
// Authority: spec §S1 + §S3 + §S4 + prototypes/queue-view.md §3

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import QueueRow from '../QueueRow';
import type { Task } from '@shared/types/task';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 't1',
    name: '图生图 · gen_01.png',
    model: 'SD XL',
    status: 'running',
    priority: 'normal',
    progress: 50,
    createdAt: '2026-07-12T00:00:00.000Z',
    ...overrides,
  };
}

describe('QueueRow', () => {
  it('V-QR-01: status=running 渲染 🔄 + [取消]', () => {
    const t = makeTask({ status: 'running' });
    render(<table><tbody><QueueRow task={t} onCancel={vi.fn()} onRetry={vi.fn()} /></tbody></table>);
    expect(screen.getByText('🔄')).toBeInTheDocument();
    expect(screen.getByTestId('queue-row-cancel-t1')).toBeInTheDocument();
  });

  it('V-QR-02: status=pending 渲染 ⏳ + 排队 #N', () => {
    const t = makeTask({ status: 'pending', progress: 0, queuePosition: 3 });
    render(<table><tbody><QueueRow task={t} onCancel={vi.fn()} onRetry={vi.fn()} /></tbody></table>);
    expect(screen.getByText('⏳')).toBeInTheDocument();
    expect(screen.getByText('排队 #3')).toBeInTheDocument();
  });

  it('V-QR-03: status=completed 渲染 ✅ + 100% + [查看结果][查看日志]', () => {
    const t = makeTask({ status: 'completed', progress: 100, resultAssetId: 'asset-1' });
    render(
      <table>
        <tbody>
          <QueueRow
            task={t}
            onCancel={vi.fn()}
            onRetry={vi.fn()}
            onViewResult={vi.fn()}
            onViewLog={vi.fn()}
          />
        </tbody>
      </table>,
    );
    expect(screen.getByText('✅')).toBeInTheDocument();
    expect(screen.getByTestId('queue-row-view-result-t1')).toBeInTheDocument();
    expect(screen.getByTestId('queue-row-view-log-t1')).toBeInTheDocument();
  });

  it('V-QR-04: status=failed 渲染 ❌ + errorMessage + [重试][查看日志]', () => {
    const t = makeTask({ status: 'failed', errorMessage: 'OOM: VRAM exceeded' });
    render(
      <table>
        <tbody>
          <QueueRow
            task={t}
            onCancel={vi.fn()}
            onRetry={vi.fn()}
            onViewLog={vi.fn()}
          />
        </tbody>
      </table>,
    );
    expect(screen.getByText('❌')).toBeInTheDocument();
    expect(screen.getByTestId('queue-row-error-t1')).toHaveTextContent('OOM: VRAM exceeded');
    expect(screen.getByTestId('queue-row-retry-t1')).toBeInTheDocument();
    expect(screen.getByTestId('queue-row-view-log-t1')).toBeInTheDocument();
  });

  it('V-QR-05: status=paused 渲染 ⏸ + [重试][取消]', () => {
    const t = makeTask({ status: 'paused' });
    render(<table><tbody><QueueRow task={t} onCancel={vi.fn()} onRetry={vi.fn()} /></tbody></table>);
    expect(screen.getByText('⏸')).toBeInTheDocument();
    expect(screen.getByTestId('queue-row-retry-t1')).toBeInTheDocument();
    expect(screen.getByTestId('queue-row-cancel-t1')).toBeInTheDocument();
  });

  it('V-QR-06: status=cancelled 渲染 🚫 + 删除线样式 (无操作按钮)', () => {
    const t = makeTask({ status: 'cancelled' });
    const { container } = render(
      <table>
        <tbody>
          <QueueRow task={t} onCancel={vi.fn()} onRetry={vi.fn()} />
        </tbody>
      </table>,
    );
    expect(screen.getByText('🚫')).toBeInTheDocument();
    const tr = container.querySelector('tr');
    expect(tr?.className).toContain('line-through');
    expect(screen.queryByTestId('queue-row-actions-t1')).not.toBeInTheDocument();
  });

  it('V-QR-07: status=cancelling 渲染 ⟳ + [取消中…] disabled', () => {
    const t = makeTask({ status: 'cancelling' });
    render(<table><tbody><QueueRow task={t} onCancel={vi.fn()} onRetry={vi.fn()} /></tbody></table>);
    expect(screen.getByText('⟳')).toBeInTheDocument();
    const btn = screen.getByTestId('queue-row-cancelling-t1');
    expect(btn).toBeDisabled();
  });

  it('V-QR-08: 点击 [取消] 调用 onCancel(id)', () => {
    const t = makeTask({ status: 'running' });
    const onCancel = vi.fn();
    render(<table><tbody><QueueRow task={t} onCancel={onCancel} onRetry={vi.fn()} /></tbody></table>);
    fireEvent.click(screen.getByTestId('queue-row-cancel-t1'));
    expect(onCancel).toHaveBeenCalledWith('t1');
  });

  it('V-QR-09: 进度条百分比正确显示', () => {
    const t = makeTask({ status: 'running', progress: 75 });
    render(<table><tbody><QueueRow task={t} onCancel={vi.fn()} onRetry={vi.fn()} /></tbody></table>);
    expect(screen.getByText('75%')).toBeInTheDocument();
    const bar = screen.getByTestId('queue-progress-bar');
    expect(bar).toHaveAttribute('aria-valuenow', '75');
  });

  it('V-QR-10: 进度越界 clamp 到 0/100', () => {
    const t = makeTask({ status: 'running', progress: 150 });
    render(<table><tbody><QueueRow task={t} onCancel={vi.fn()} onRetry={vi.fn()} /></tbody></table>);
    const bar = screen.getByTestId('queue-progress-bar');
    expect(bar).toHaveAttribute('aria-valuenow', '100');
  });
});
