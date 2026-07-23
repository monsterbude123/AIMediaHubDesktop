// src/components/diagnostic/__tests__/HealthCard.test.tsx
// Phase C1: HealthCard — 4 种颜色变体 + 点击回调

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HealthCard } from '../HealthCard';

describe('HealthCard', () => {
  it('green 变体: 正常 dot + "正常" 文字', () => {
    render(<HealthCard source="axum" label="Axum" status="green" />);
    const card = screen.getByTestId('health-card-axum');
    expect(card.getAttribute('data-status')).toBe('green');
    expect(screen.getByText('正常')).toBeInTheDocument();
  });

  it('amber 变体: 警告 dot + "警告" 文字', () => {
    render(<HealthCard source="scanner" label="Scanner" status="amber" />);
    const card = screen.getByTestId('health-card-scanner');
    expect(card.getAttribute('data-status')).toBe('amber');
    expect(screen.getByText('警告')).toBeInTheDocument();
  });

  it('red 变体: 异常 dot + "异常" 文字 + red border', () => {
    render(<HealthCard source="db" label="DB" status="red" />);
    const card = screen.getByTestId('health-card-db');
    expect(card.getAttribute('data-status')).toBe('red');
    expect(screen.getByText('异常')).toBeInTheDocument();
    expect(card.style.borderColor).toBe('rgba(239, 68, 68, 0.3)');
  });

  it('gray 变体: 灰 dot + "未知" 文字', () => {
    render(<HealthCard source="sse" label="SSE" status="gray" />);
    const card = screen.getByTestId('health-card-sse');
    expect(card.getAttribute('data-status')).toBe('gray');
    expect(screen.getByText('未知')).toBeInTheDocument();
  });

  it('渲染 description 和 detail', () => {
    render(
      <HealthCard
        source="axum"
        label="Axum"
        status="green"
        description="服务运行正常"
        detail="响应时间: 12ms"
      />,
    );
    expect(screen.getByText('服务运行正常')).toBeInTheDocument();
    expect(screen.getByText('响应时间: 12ms')).toBeInTheDocument();
  });

  it('不传 description/detail 时不渲染对应元素', () => {
    const { container } = render(
      <HealthCard source="axum" label="Axum" status="green" />,
    );
    const paragraphs = container.querySelectorAll('p');
    expect(paragraphs.length).toBe(0);
  });

  it('点击时触发 onClick 回调', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<HealthCard source="axum" label="Axum" status="red" onClick={onClick} />);
    await user.click(screen.getByTestId('health-card-axum'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('无 onClick 时按钮 disabled', () => {
    render(<HealthCard source="axum" label="Axum" status="green" />);
    const btn = screen.getByTestId('health-card-axum');
    expect(btn).toBeDisabled();
  });
});
