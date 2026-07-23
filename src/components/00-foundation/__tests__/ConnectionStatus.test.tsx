// F.8 — ConnectionStatus 组件测试
// 覆盖: connected/degraded/disconnected 三种状态
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ConnectionStatus } from '../ConnectionStatus';

describe('ConnectionStatus', () => {
  it('connected → 绿点 + "就绪"', () => {
    render(<ConnectionStatus status="connected" />);
    expect(screen.getByText('就绪')).toBeInTheDocument();
    const dot = document.querySelector('.bg-state-success');
    expect(dot).toBeTruthy();
  });

  it('degraded → 黄点 + "降级"', () => {
    render(<ConnectionStatus status="degraded" />);
    expect(screen.getByText('降级')).toBeInTheDocument();
    const dot = document.querySelector('.bg-state-warning');
    expect(dot).toBeTruthy();
  });

  it('disconnected → 红点 + "离线"', () => {
    render(<ConnectionStatus status="disconnected" />);
    expect(screen.getByText('离线')).toBeInTheDocument();
    const dot = document.querySelector('.bg-state-error');
    expect(dot).toBeTruthy();
  });

  it('aria-label 反映状态', () => {
    render(<ConnectionStatus status="connected" />);
    expect(screen.getByLabelText('连接状态: 就绪')).toBeInTheDocument();
  });
});
