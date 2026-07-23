// src/components/diagnostic/__tests__/HealthGrid.test.tsx
// Phase C1: HealthGrid — Loading → Normal → Error 三态

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HealthGrid } from '../HealthGrid';
import type { HealthGridSource } from '../HealthGrid';

const mockSources: HealthGridSource[] = [
  { source: 'axum', label: 'Axum', status: 'green' },
  { source: 'scanner', label: 'Scanner', status: 'red', description: '连接失败' },
  { source: 'db', label: 'DB', status: 'amber' },
];

describe('HealthGrid', () => {
  it('Loading 态: 6 张 skeleton 卡片', () => {
    render(<HealthGrid sources={[]} isLoading={true} />);
    expect(screen.getByTestId('health-grid-loading')).toBeInTheDocument();
    // 6 skeleton cards
    for (let i = 0; i < 6; i++) {
      expect(screen.getByTestId(`health-grid-skeleton-${i}`)).toBeInTheDocument();
    }
  });

  it('Error 态: 6 张 gray dot + "未知"', () => {
    render(<HealthGrid sources={[]} isError={true} />);
    expect(screen.getByTestId('health-grid-error')).toBeInTheDocument();
    // All cards show "未知"
    const unknownEls = screen.getAllByText('未知');
    expect(unknownEls.length).toBe(6);
  });

  it('Empty 态: sources 为空且非 loading/error → 6 张 green "正常"', () => {
    render(<HealthGrid sources={[]} />);
    expect(screen.getByTestId('health-grid')).toBeInTheDocument();
    const normalEls = screen.getAllByText('正常');
    expect(normalEls.length).toBeGreaterThanOrEqual(3);
  });

  it('Normal 态: 渲染 sources 数组中的每张卡片', () => {
    render(<HealthGrid sources={mockSources} />);
    expect(screen.getByTestId('health-grid')).toBeInTheDocument();
    expect(screen.getByTestId('health-card-axum')).toBeInTheDocument();
    expect(screen.getByTestId('health-card-scanner')).toBeInTheDocument();
    expect(screen.getByTestId('health-card-db')).toBeInTheDocument();
  });

  it('点击卡片触发 onCardClick 并传入 source', async () => {
    const onCardClick = vi.fn();
    const user = userEvent.setup();
    render(<HealthGrid sources={mockSources} onCardClick={onCardClick} />);
    await user.click(screen.getByTestId('health-card-axum'));
    expect(onCardClick).toHaveBeenCalledWith('axum');
  });
});
