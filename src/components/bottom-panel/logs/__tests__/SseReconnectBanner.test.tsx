// src/components/bottom-panel/logs/__tests__/SseReconnectBanner.test.tsx
// 12-bottom-panel-logs: SseReconnectBanner 单元测试
// 验证 4 状态 (connecting/reconnecting/offline/open) 渲染行为

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SseReconnectBanner from '../SseReconnectBanner';

describe('SseReconnectBanner', () => {
  it('open 状态不渲染横幅', () => {
    const { container } = render(<SseReconnectBanner status="open" />);
    expect(container.firstChild).toBeNull();
  });

  it('closed 状态不渲染横幅', () => {
    const { container } = render(<SseReconnectBanner status="closed" />);
    expect(container.firstChild).toBeNull();
  });

  it('connecting 状态显示连接中横幅', () => {
    render(<SseReconnectBanner status="connecting" />);
    const banner = screen.getByTestId('sse-banner-connecting');
    expect(banner).toBeInTheDocument();
    expect(banner.textContent).toContain('正在连接日志服务');
  });

  it('reconnecting 状态显示重连横幅（含次数）', () => {
    render(<SseReconnectBanner status="reconnecting" reconnectAttempt={2} />);
    const banner = screen.getByTestId('sse-banner-reconnecting');
    expect(banner).toBeInTheDocument();
    expect(banner.textContent).toContain('正在重连');
    expect(banner.textContent).toContain('第 2 次');
  });

  it('offline 状态显示离线横幅（含重试按钮）', () => {
    const onReconnect = vi.fn();
    render(<SseReconnectBanner status="offline" reconnectAttempt={3} onReconnect={onReconnect} />);
    const banner = screen.getByTestId('sse-banner-offline');
    expect(banner).toBeInTheDocument();
    expect(banner.textContent).toContain('已重试 3 次');
    const retryBtn = screen.getByText('重试');
    fireEvent.click(retryBtn);
    expect(onReconnect).toHaveBeenCalledTimes(1);
  });

  it('offline 状态不提供 onReconnect 时不渲染重试按钮', () => {
    render(<SseReconnectBanner status="offline" reconnectAttempt={3} />);
    expect(screen.queryByText('重试')).not.toBeInTheDocument();
  });
});
