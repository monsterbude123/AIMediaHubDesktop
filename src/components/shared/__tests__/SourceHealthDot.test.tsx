// src/components/shared/__tests__/SourceHealthDot.test.tsx
// 19-source-health-monitor: SourceHealthDot 圆点组件单元测试
// T4.1 [TDD] — 3 个核心场景：
//   1. status 切换 className（healthy/idle/unhealthy 三色 + 形状）
//   2. tooltip 文案（含 source 名 + 状态描述）
//   3. 默认属性（不传 status 时降级为 idle）

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SourceHealthDot } from '../SourceHealthDot';
import type { LogSource } from '@/components/bottom-panel/logs/types';

describe('SourceHealthDot', () => {
  it('test_status_class: status=healthy → data-status="healthy"', () => {
    render(<SourceHealthDot source="axum" status="healthy" />);
    const dot = screen.getByTestId('source-health-dot-axum');
    expect(dot.getAttribute('data-status')).toBe('healthy');
  });

  it('test_status_class: status=idle → data-status="idle"', () => {
    render(<SourceHealthDot source="scanner" status="idle" />);
    const dot = screen.getByTestId('source-health-dot-scanner');
    expect(dot.getAttribute('data-status')).toBe('idle');
  });

  it('test_status_class: status=unhealthy → data-status="unhealthy" + aria-label 包含"启动失败"', () => {
    render(<SourceHealthDot source="db" status="unhealthy" error="connection refused" />);
    const dot = screen.getByTestId('source-health-dot-db');
    expect(dot.getAttribute('data-status')).toBe('unhealthy');
    expect(dot.getAttribute('aria-label')).toContain('启动失败');
  });

  it('test_tooltip_text: tooltip 包含 source 名称 + 状态描述', () => {
    const { container } = render(
      <SourceHealthDot source="axum" status="idle" lastSeenMs={Date.now() - 35000} />,
    );
    // tooltip 文本以 data-testid 暴露（实现可选渲染 aria-label 或 tooltip content）
    const dot = container.querySelector('[data-testid="source-health-dot-axum"]');
    expect(dot).not.toBeNull();
    // aria-label 必须可读（spec §7.4 a11y）
    const aria = dot!.getAttribute('aria-label') ?? '';
    expect(aria).toContain('AXUM');
    expect(aria.toLowerCase()).toMatch(/idle|沉寂/);
  });

  it('test_default_idle: 不传 status 时降级为 idle', () => {
    // 编译期通过（status optional），运行期 data-status 应为 idle
    render(<SourceHealthDot source="plugin" />);
    const dot = screen.getByTestId('source-health-dot-plugin');
    expect(dot.getAttribute('data-status')).toBe('idle');
  });

  it('test_render_all_sources: 10 source 都能渲染且 testid 唯一', () => {
    const sources: LogSource[] = [
      'axum', 'scanner', 'db', 'asset', 'plugin',
      'aigc', 'http', 'diagnostic', 'sse', 'workbench',
    ];
    const { container } = render(
      <div>
        {sources.map((s) => (
          <SourceHealthDot key={s} source={s} status="healthy" />
        ))}
      </div>,
    );
    for (const s of sources) {
      expect(container.querySelector(`[data-testid="source-health-dot-${s}"]`)).not.toBeNull();
    }
  });
});
