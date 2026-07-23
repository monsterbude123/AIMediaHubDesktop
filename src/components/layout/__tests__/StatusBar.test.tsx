// src/components/layout/__tests__/StatusBar.test.tsx
// Phase 2: StatusBar Props 接口测试

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import StatusBar from '../StatusBar';

// mock useProblemsData 避免网络副作用
vi.mock('@/hooks/useProblemsData', () => ({
  useProblemsData: () => ({ data: { unresolved: 0 }, isLoading: false, error: null, refetch: vi.fn() }),
}));

describe('StatusBar (Phase 2 — Props)', () => {
  it('渲染连接状态（connected）', () => {
    render(
      <StatusBar connectionStatus="connected" mountPoints={0} version="1.0.0" />
    );
    expect(screen.getByLabelText('连接状态: 就绪')).toBeInTheDocument();
  });

  it('渲染连接状态（degraded）', () => {
    render(
      <StatusBar connectionStatus="degraded" mountPoints={0} version="1.0.0" />
    );
    expect(screen.getByLabelText('连接状态: 降级')).toBeInTheDocument();
  });

  it('渲染连接状态（disconnected）', () => {
    render(
      <StatusBar connectionStatus="disconnected" mountPoints={0} version="1.0.0" />
    );
    expect(screen.getByLabelText('连接状态: 离线')).toBeInTheDocument();
  });

  it('显示版本号', () => {
    render(
      <StatusBar connectionStatus="connected" mountPoints={0} version="2.5.0" />
    );
    expect(screen.getByText('AIGC Media Hub v2.5.0')).toBeInTheDocument();
  });

  it('显示 mountPoints 数量', () => {
    render(
      <StatusBar connectionStatus="connected" mountPoints={3} version="1.0.0" />
    );
    expect(screen.getByText('挂载点: 3')).toBeInTheDocument();
  });

  it('显示 UTF-8 编码信息', () => {
    render(
      <StatusBar connectionStatus="connected" mountPoints={0} version="1.0.0" />
    );
    expect(screen.getByText('UTF-8 | Ln 1, Col 1')).toBeInTheDocument();
  });

  it('footer 有正确的固定高度', () => {
    render(
      <StatusBar connectionStatus="connected" mountPoints={0} version="1.0.0" />
    );
    const footer = screen.getByRole('contentinfo');
    expect(footer.className).toContain('h-7');
    expect(footer.className).toContain('shrink-0');
    expect(footer.className).toContain('bg-card');
  });
});
