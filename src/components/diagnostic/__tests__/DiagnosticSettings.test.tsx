// src/components/diagnostic/__tests__/DiagnosticSettings.test.tsx
// Phase D 测试: SettingsPage 诊断配置 3 滑块 — 正常/越界/SH-CONFIG 错误/保存 disabled
// 对应 tasks.md E2.8 + D1
// Draft 模式: 滑块编辑本地缓冲 → 保存按钮提交到 store

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from 'next-themes';
import SettingsPage from '@/pages/SettingsPage';
import { useDiagnosticStore, __resetDiagnosticStoreForTest } from '@shared/stores/diagnosticStore';

/** 辅助：渲染 SettingsPage 并切换到 diagnostics 分类 */
function renderSettingsPageWithDiagnostics() {
  const result = render(
    <BrowserRouter>
      <ThemeProvider attribute="class" enableSystem defaultTheme="dark">
        <SettingsPage />
      </ThemeProvider>
    </BrowserRouter>,
  );

  const diagNav = screen.queryByText('诊断与日志');
  if (diagNav) {
    fireEvent.click(diagNav);
  }

  return result;
}

describe('DiagnosticSettings — 3 滑块配置 (Draft + Save)', () => {
  beforeEach(() => {
    __resetDiagnosticStoreForTest();
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 1440,
    });
  });

  afterEach(() => {
    __resetDiagnosticStoreForTest();
  });

  // ── D1.1: 3 滑块渲染默认值 ──

  it('渲染 3 个源健康配置滑块，默认值为 30s / 5s / 60s', () => {
    renderSettingsPageWithDiagnostics();

    expect(screen.getByText('源健康监控配置')).toBeInTheDocument();

    const sliders = screen.getAllByRole('slider');
    expect(sliders).toHaveLength(3);

    expect(screen.getByText('30秒')).toBeInTheDocument();
    expect(screen.getByText('5秒')).toBeInTheDocument();
    expect(screen.getByText('60秒')).toBeInTheDocument();
  });

  it('默认值（30s/5s/60s）时保存按钮 disabled（无修改）', () => {
    renderSettingsPageWithDiagnostics();

    const saveBtn = screen.getByTestId('diagnostic-save-btn');
    expect(saveBtn).toBeDisabled();
  });

  // ── D1.2: 滑块调整 → draft 更新 + 保存按钮启用 ──

  it('调整源活跃度阈值为 60s 后保存按钮启用', () => {
    renderSettingsPageWithDiagnostics();

    const sliders = screen.getAllByRole('slider');
    fireEvent.change(sliders[0], { target: { value: '60' } });

    // 阈值 60s + 防抖默认 60s → 两个 "60秒"
    const texts60 = screen.getAllByText('60秒');
    expect(texts60.length).toBeGreaterThanOrEqual(1);

    const saveBtn = screen.getByTestId('diagnostic-save-btn');
    expect(saveBtn).not.toBeDisabled();
  });

  it('调整后保存，store 同步更新', () => {
    renderSettingsPageWithDiagnostics();

    const sliders = screen.getAllByRole('slider');
    // 调整阈值到 60s
    fireEvent.change(sliders[0], { target: { value: '60' } });
    // 点击保存
    fireEvent.click(screen.getByTestId('diagnostic-save-btn'));

    const store = useDiagnosticStore.getState();
    expect(store.sourceHealthThresholdMs).toBe(60000);
  });

  it('调整扫描周期为 10s 后保存，store 同步更新', () => {
    renderSettingsPageWithDiagnostics();

    const sliders = screen.getAllByRole('slider');
    fireEvent.change(sliders[1], { target: { value: '10' } });
    fireEvent.click(screen.getByTestId('diagnostic-save-btn'));

    const store = useDiagnosticStore.getState();
    expect(store.sourceHealthCheckIntervalMs).toBe(10000);
  });

  it('调整诊断防抖为 120s 后保存，store 同步更新', () => {
    renderSettingsPageWithDiagnostics();

    const sliders = screen.getAllByRole('slider');
    fireEvent.change(sliders[2], { target: { value: '120' } });
    fireEvent.click(screen.getByTestId('diagnostic-save-btn'));

    const store = useDiagnosticStore.getState();
    expect(store.sourceHealthDiagCooldownMs).toBe(120000);
  });

  // ── D1.3: SH-CONFIG 约束校验 ──

  it('扫描周期 >= 源活跃度阈值时显示 SH-CONFIG-001 错误，保存 disabled', () => {
    renderSettingsPageWithDiagnostics();

    const sliders = screen.getAllByRole('slider');

    // 阈值调到 10s, 扫描周期调到 15s (>= 阈值)
    fireEvent.change(sliders[0], { target: { value: '10' } });
    fireEvent.change(sliders[1], { target: { value: '15' } });

    // 约束错误显示
    const errorBox = screen.getByTestId('diagnostic-config-errors');
    expect(errorBox).toBeInTheDocument();
    expect(errorBox.textContent).toContain('SH-CONFIG-001');
    expect(errorBox.textContent).toContain('扫描周期');

    // 保存按钮 disabled
    expect(screen.getByTestId('diagnostic-save-btn')).toBeDisabled();
  });

  it('诊断防抖 < 源活跃度阈值时显示 SH-CONFIG-001 错误', () => {
    renderSettingsPageWithDiagnostics();

    const sliders = screen.getAllByRole('slider');

    // 阈值调到 120s, 防抖默认 60s < 120s
    fireEvent.change(sliders[0], { target: { value: '120' } });

    const errorBox = screen.getByTestId('diagnostic-config-errors');
    expect(errorBox).toBeInTheDocument();
    expect(errorBox.textContent).toContain('诊断防抖');
  });

  it('阈值 / 扫描周期 < 2 时显示 SH-CONFIG-001 错误', () => {
    renderSettingsPageWithDiagnostics();

    const sliders = screen.getAllByRole('slider');

    // 阈值 10s, 扫描周期 6s → 10/6 = 1.67 < 2
    fireEvent.change(sliders[0], { target: { value: '10' } });
    fireEvent.change(sliders[1], { target: { value: '6' } });

    const errorBox = screen.getByTestId('diagnostic-config-errors');
    expect(errorBox).toBeInTheDocument();
    expect(errorBox.textContent).toContain('>= 2');
  });

  // ── D1.4: 合法值无错误 ──

  it('合法组合（30s/5s/60s）无错误显示', () => {
    renderSettingsPageWithDiagnostics();

    const errorBox = screen.queryByTestId('diagnostic-config-errors');
    expect(errorBox).not.toBeInTheDocument();
  });

  it('合法组合（60s/10s/120s）无错误，可保存', () => {
    renderSettingsPageWithDiagnostics();

    const sliders = screen.getAllByRole('slider');
    fireEvent.change(sliders[0], { target: { value: '60' } });
    fireEvent.change(sliders[1], { target: { value: '10' } });
    fireEvent.change(sliders[2], { target: { value: '120' } });

    const errorBox = screen.queryByTestId('diagnostic-config-errors');
    expect(errorBox).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('diagnostic-save-btn'));

    const store = useDiagnosticStore.getState();
    expect(store.sourceHealthThresholdMs).toBe(60000);
    expect(store.sourceHealthCheckIntervalMs).toBe(10000);
    expect(store.sourceHealthDiagCooldownMs).toBe(120000);
  });

  // ── D1.5: 约束违反时不保存 ──

  it('约束违反时 store 值不更新', () => {
    renderSettingsPageWithDiagnostics();

    const sliders = screen.getAllByRole('slider');
    // 尝试非法组合：阈值 10s, 扫描周期 8s → 10/8 < 2
    fireEvent.change(sliders[0], { target: { value: '10' } });
    fireEvent.change(sliders[1], { target: { value: '8' } });

    // 保存按钮 disabled，无法保存
    const saveBtn = screen.getByTestId('diagnostic-save-btn');
    expect(saveBtn).toBeDisabled();

    // store 值未改变
    const store = useDiagnosticStore.getState();
    expect(store.sourceHealthThresholdMs).toBe(30000);  // 默认值
    expect(store.sourceHealthCheckIntervalMs).toBe(5000);
  });

  // ── D1.6: 保存后按钮恢复 disabled ──

  it('保存成功后按钮恢复 disabled，配置已修改文本消失', () => {
    renderSettingsPageWithDiagnostics();

    const sliders = screen.getAllByRole('slider');
    fireEvent.change(sliders[0], { target: { value: '60' } });

    expect(screen.getByText('配置已修改')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('diagnostic-save-btn'));

    expect(screen.getByTestId('diagnostic-save-btn')).toBeDisabled();
    expect(screen.queryByText('配置已修改')).not.toBeInTheDocument();
  });
});
