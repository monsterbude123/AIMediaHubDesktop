// src/components/bottom-panel/logs/__tests__/SourceHealthBanner.test.tsx
// 19-source-health-monitor: SourceHealthBanner 横幅组件单元测试
// T4.3 [TDD] — 折叠行为测试（spec §6.3）：
//   - 1 个 source 异常 → 正常显示
//   - 3 个 source 异常 → 正常显示
//   - >3 个 source 异常 → 折叠为「N 个 source 异常」+ 展开按钮
//   - 0 source 异常 → 不渲染

import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SourceHealthBanner } from '../SourceHealthBanner';
import type { SourceHealth } from '@shared/types/sourceHealth';
import type { LogSource } from '@/components/bottom-panel/logs/types';

function makeDetailedHealth(
  abnormal: { source: LogSource; status: 'idle' | 'unhealthy'; idleDurationMs?: number; error?: string }[],
): Record<LogSource, SourceHealth> {
  const sources: LogSource[] = [
    'axum', 'scanner', 'db', 'asset', 'plugin',
    'aigc', 'http', 'diagnostic', 'sse', 'workbench',
  ];
  const result = {} as Record<LogSource, SourceHealth>;
  const now = Date.now();
  for (const s of sources) {
    const abnormalEntry = abnormal.find((a) => a.source === s);
    if (abnormalEntry) {
      result[s] = {
        source: s,
        status: abnormalEntry.status,
        lastSeenMs: now - (abnormalEntry.idleDurationMs ?? 35000),
        idleDurationMs: abnormalEntry.idleDurationMs,
        error: abnormalEntry.error,
      };
    } else {
      result[s] = {
        source: s,
        status: 'healthy',
        lastSeenMs: now,
      };
    }
  }
  return result;
}

describe('SourceHealthBanner', () => {
  it('test_fold_behavior: 1 个 idle source → 正常显示「AXUM 已沉寂 35s」', () => {
    const detailedHealth = makeDetailedHealth([
      { source: 'axum', status: 'idle', idleDurationMs: 35000 },
    ]);
    render(<SourceHealthBanner detailedHealth={detailedHealth} />);
    expect(screen.getByTestId('source-health-banner')).toBeInTheDocument();
    expect(screen.getByText(/AXUM/)).toBeInTheDocument();
    expect(screen.getByText(/已沉寂/)).toBeInTheDocument();
  });

  it('test_fold_behavior: 1 个 unhealthy source → 显示「启动失败: error message」', () => {
    const detailedHealth = makeDetailedHealth([
      { source: 'scanner', status: 'unhealthy', error: 'connection refused' },
    ]);
    render(<SourceHealthBanner detailedHealth={detailedHealth} />);
    expect(screen.getByTestId('source-health-banner')).toBeInTheDocument();
    expect(screen.getByText(/SCANNER/)).toBeInTheDocument();
    expect(screen.getByText(/启动失败/)).toBeInTheDocument();
    expect(screen.getByText(/connection refused/)).toBeInTheDocument();
  });

  it('test_fold_behavior: 0 个异常 source → 不渲染 banner', () => {
    const detailedHealth = makeDetailedHealth([]);
    const { container } = render(<SourceHealthBanner detailedHealth={detailedHealth} />);
    expect(container.querySelector('[data-testid="source-health-banner"]')).toBeNull();
  });

  it('test_fold_behavior: 4+ 个异常 source → 折叠为「N 个 source 异常」', () => {
    const detailedHealth = makeDetailedHealth([
      { source: 'axum', status: 'idle', idleDurationMs: 35000 },
      { source: 'scanner', status: 'idle', idleDurationMs: 40000 },
      { source: 'db', status: 'unhealthy', error: 'connection refused' },
      { source: 'asset', status: 'idle', idleDurationMs: 50000 },
    ]);
    const { container } = render(<SourceHealthBanner detailedHealth={detailedHealth} />);
    // 折叠摘要应可见（data-testid-collapsed 属性标记折叠态）
    expect(
      container.querySelector('[data-testid-collapsed="source-health-banner-collapsed"]'),
    ).not.toBeNull();
    expect(screen.getByText(/4 个 source 异常/)).toBeInTheDocument();

    // 展开按钮存在
    const expandBtn = screen.getByTestId('source-health-banner-expand');
    expect(expandBtn).toBeInTheDocument();

    // 默认不显示具体 source 列表
    expect(screen.queryByTestId('source-health-banner-item-axum')).toBeNull();
  });

  it('test_fold_behavior: 4+ 个异常 → 点击展开 → 显示具体 source 列表', () => {
    const detailedHealth = makeDetailedHealth([
      { source: 'axum', status: 'idle', idleDurationMs: 35000 },
      { source: 'scanner', status: 'idle', idleDurationMs: 40000 },
      { source: 'db', status: 'unhealthy', error: 'connection refused' },
      { source: 'asset', status: 'idle', idleDurationMs: 50000 },
    ]);
    render(<SourceHealthBanner detailedHealth={detailedHealth} />);

    // 折叠态 → 点击展开
    const expandBtn = screen.getByTestId('source-health-banner-expand');
    fireEvent.click(expandBtn);

    // 展开后具体条目可见
    expect(screen.getByTestId('source-health-banner-item-axum')).toBeInTheDocument();
    expect(screen.getByTestId('source-health-banner-item-scanner')).toBeInTheDocument();
    expect(screen.getByTestId('source-health-banner-item-db')).toBeInTheDocument();
    expect(screen.getByTestId('source-health-banner-item-asset')).toBeInTheDocument();
  });
});
