// src/components/diagnostic/__tests__/MetricCard.test.tsx
// Phase C2: MetricCard — 4 指标 loading/normal

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MetricCard } from '../MetricCard';

describe('MetricCard', () => {
  it('Loading 态: 数值 "--", 进度条 width 0%', () => {
    render(
      <MetricCard label="CPU" value="45" percentage={45} color="primary" unit="%" isLoading={true} />,
    );
    expect(screen.getByTestId('metric-card-CPU-loading')).toBeInTheDocument();
    expect(screen.getByText('--')).toBeInTheDocument();
  });

  it('Normal 态: 正确显示 value + unit + 进度条', () => {
    render(
      <MetricCard label="CPU" value="45" percentage={62} color="primary" unit="%" />,
    );
    expect(screen.getByTestId('metric-card-CPU')).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument();
    expect(screen.getByText('%')).toBeInTheDocument();

    const bar = screen.getByTestId('metric-card-bar-CPU');
    expect(bar.style.width).toBe('62%');
  });

  it('percentage 被 clamp 到 0-100', () => {
    render(
      <MetricCard label="内存" value="150" percentage={150} color="warning" />,
    );
    const bar = screen.getByTestId('metric-card-bar-内存');
    expect(bar.style.width).toBe('100%');
  });

  it('percentage 负值 → clamp 到 0%', () => {
    render(
      <MetricCard label="内存" value="-5" percentage={-5} color="warning" />,
    );
    const bar = screen.getByTestId('metric-card-bar-内存');
    expect(bar.style.width).toBe('0%');
  });

  it('primary 色进度条', () => {
    render(<MetricCard label="CPU" value="30" percentage={30} color="primary" />);
    const bar = screen.getByTestId('metric-card-bar-CPU');
    expect(bar.className).toContain('bg-primary');
  });

  it('info 色进度条', () => {
    render(<MetricCard label="内存" value="50" percentage={50} color="info" />);
    const bar = screen.getByTestId('metric-card-bar-内存');
    expect(bar.className).toContain('bg-[#3B82F6]');
  });

  it('warning 色进度条', () => {
    render(<MetricCard label="GPU" value="85" percentage={85} color="warning" />);
    const bar = screen.getByTestId('metric-card-bar-GPU');
    expect(bar.className).toContain('bg-[#F59E0B]');
  });

  it('不传 unit 时仅显示 value', () => {
    const { container } = render(
      <MetricCard label="网络" value="120" percentage={40} color="primary" />,
    );
    expect(screen.getByText('120')).toBeInTheDocument();
    // 没有 unit 文本
    const spans = container.querySelectorAll('span.text-\\[10px\\].text-muted-foreground');
    expect(spans.length).toBe(0);
  });
});
