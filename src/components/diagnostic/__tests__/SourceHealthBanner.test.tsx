// src/components/diagnostic/__tests__/SourceHealthBanner.test.tsx
// Phase C7: SourceHealthBanner — 沉寂/失败/折叠展开
// 测试定位: 诊断系统 SourceHealthBanner 行为契约
// 引用组件: src/components/bottom-panel/logs/SourceHealthBanner.tsx

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SourceHealthBanner } from '@/components/bottom-panel/logs/SourceHealthBanner';
import type { SourceHealth } from '@shared/types/sourceHealth';

const now = Date.now();

function makeHealth(
  source: string,
  status: 'healthy' | 'idle' | 'unhealthy',
  opts?: { idleDurationMs?: number; error?: string },
): SourceHealth {
  return {
    source: source as SourceHealth['source'],
    status,
    lastSeenMs: now,
    idleDurationMs: opts?.idleDurationMs,
    error: opts?.error,
  };
}

describe('SourceHealthBanner (diagnostic C7)', () => {
  it('0 异常: 不渲染', () => {
    const health: Record<string, SourceHealth> = {
      axum: makeHealth('axum', 'healthy'),
      scanner: makeHealth('scanner', 'healthy'),
    };
    const { container } = render(
      <SourceHealthBanner detailedHealth={health as Record<typeof health extends Record<infer K, SourceHealth> ? K : never, SourceHealth>} />,
    );
    expect(screen.queryByTestId('source-health-banner')).toBeNull();
  });

  it('沉寂文案: idle source 显示 "AXUM 已沉寂 35s"', () => {
    const health: Record<string, SourceHealth> = {
      axum: makeHealth('axum', 'idle', { idleDurationMs: 35000 }),
      scanner: makeHealth('scanner', 'healthy'),
    };
    render(
      <SourceHealthBanner
        detailedHealth={health as Record<string, SourceHealth>}
      />,
    );
    expect(screen.getByTestId('source-health-banner')).toBeInTheDocument();
    // 文案含 "已沉寂" + source 名
    const item = screen.getByTestId('source-health-banner-item-axum');
    expect(item.textContent).toContain('AXUM');
    expect(item.textContent).toContain('已沉寂');
  });

  it('启动失败文案: unhealthy source 显示 "SCANNER 启动失败: connection refused"', () => {
    const health: Record<string, SourceHealth> = {
      scanner: makeHealth('scanner', 'unhealthy', { error: 'connection refused' }),
      axum: makeHealth('axum', 'healthy'),
    };
    render(
      <SourceHealthBanner
        detailedHealth={health as Record<string, SourceHealth>}
      />,
    );
    const item = screen.getByTestId('source-health-banner-item-scanner');
    expect(item.textContent).toContain('启动失败');
    expect(item.textContent).toContain('connection refused');
  });

  it('> 3 异常: 折叠态显示 "N 个 source 异常" + 展开按钮', () => {
    const health: Record<string, SourceHealth> = {
      axum: makeHealth('axum', 'idle', { idleDurationMs: 10000 }),
      scanner: makeHealth('scanner', 'idle', { idleDurationMs: 20000 }),
      db: makeHealth('db', 'idle', { idleDurationMs: 30000 }),
      asset: makeHealth('asset', 'idle', { idleDurationMs: 40000 }),
    };
    render(
      <SourceHealthBanner
        detailedHealth={health as Record<string, SourceHealth>}
        foldThreshold={3}
      />,
    );
    // 折叠态: data-testid-collapsed 为自定义属性
    expect(document.querySelector('[data-testid-collapsed]')).toBeInTheDocument();
    expect(screen.getByTestId('source-health-banner-summary').textContent).toContain('4 个 source 异常');
    expect(screen.getByTestId('source-health-banner-expand')).toBeInTheDocument();
  });

  it('展开按钮: 点击后显示逐条详情 + 收起按钮', async () => {
    const user = userEvent.setup();
    const health: Record<string, SourceHealth> = {
      axum: makeHealth('axum', 'idle', { idleDurationMs: 10000 }),
      scanner: makeHealth('scanner', 'idle', { idleDurationMs: 20000 }),
      db: makeHealth('db', 'idle', { idleDurationMs: 30000 }),
      asset: makeHealth('asset', 'idle', { idleDurationMs: 40000 }),
    };
    render(
      <SourceHealthBanner
        detailedHealth={health as Record<string, SourceHealth>}
        foldThreshold={3}
      />,
    );
    // 折叠态 → 点击展开
    await user.click(screen.getByTestId('source-health-banner-expand'));
    // 现在应该能看到逐条 item
    expect(screen.getByTestId('source-health-banner-item-axum')).toBeInTheDocument();
    expect(screen.getByTestId('source-health-banner-item-scanner')).toBeInTheDocument();
    expect(screen.getByTestId('source-health-banner-collapse')).toBeInTheDocument();
  });

  it('收起按钮: 点击后回到折叠态', async () => {
    const user = userEvent.setup();
    const health: Record<string, SourceHealth> = {
      axum: makeHealth('axum', 'idle', { idleDurationMs: 10000 }),
      scanner: makeHealth('scanner', 'idle', { idleDurationMs: 20000 }),
      db: makeHealth('db', 'idle', { idleDurationMs: 30000 }),
      asset: makeHealth('asset', 'idle', { idleDurationMs: 40000 }),
    };
    render(
      <SourceHealthBanner
        detailedHealth={health as Record<string, SourceHealth>}
        foldThreshold={3}
      />,
    );
    // 展开
    await user.click(screen.getByTestId('source-health-banner-expand'));
    // 确认展开
    expect(screen.getByTestId('source-health-banner-collapse')).toBeInTheDocument();
    // 收起
    await user.click(screen.getByTestId('source-health-banner-collapse'));
    // 回到折叠态
    expect(document.querySelector('[data-testid-collapsed]')).toBeInTheDocument();
  });
});
