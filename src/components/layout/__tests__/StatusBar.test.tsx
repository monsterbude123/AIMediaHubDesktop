// src/components/layout/__tests__/StatusBar.test.tsx
// Phase 2: StatusBar Props 接口测试
// Phase C7: 诊断状态集成 — green dot + "已连接" / yellow + "断开" + 服务计数

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import StatusBar from '../StatusBar';

// mock useProblemsData 避免网络副作用 (保持兼容)
vi.mock('@/hooks/useProblemsData', () => ({
  useProblemsData: () => ({ data: { unresolved: 0 }, isLoading: false, error: null, refetch: vi.fn() }),
}));

describe('StatusBar (Phase C7 — 诊断集成)', () => {
  it('渲染连接状态（connected）→ green dot + "已连接"', () => {
    render(
      <StatusBar connectionStatus="connected" mountPoints={0} version="1.0.0" />
    );
    expect(screen.getByLabelText('连接状态: 已连接')).toBeInTheDocument();
    const dot = screen.getByTestId('statusbar-connection-dot');
    expect(dot.className).toContain('bg-[#22C55E]');
  });

  it('渲染连接状态（degraded）→ amber dot + "降级"', () => {
    render(
      <StatusBar connectionStatus="degraded" mountPoints={0} version="1.0.0" />
    );
    expect(screen.getByLabelText('连接状态: 降级')).toBeInTheDocument();
    const dot = screen.getByTestId('statusbar-connection-dot');
    expect(dot.className).toContain('bg-[#F59E0B]');
  });

  it('渲染连接状态（disconnected）→ red dot + "断开"', () => {
    render(
      <StatusBar connectionStatus="disconnected" mountPoints={0} version="1.0.0" />
    );
    expect(screen.getByLabelText('连接状态: 断开')).toBeInTheDocument();
    const dot = screen.getByTestId('statusbar-connection-dot');
    expect(dot.className).toContain('bg-[#EF4444]');
  });

  it('显示 serviceCount', () => {
    render(
      <StatusBar
        connectionStatus="connected"
        mountPoints={0}
        version="1.0.0"
        serviceCount={{ healthy: 8, total: 10 }}
      />
    );
    expect(screen.getByText('服务: 8/10')).toBeInTheDocument();
  });

  it('不传 serviceCount 时不渲染服务计数', () => {
    render(
      <StatusBar connectionStatus="connected" mountPoints={0} version="1.0.0" />
    );
    expect(screen.queryByText(/服务:/)).toBeNull();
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
