// e2e/e2e-1-connectivity.spec.ts
// 19-source-health-monitor §7 E2E 1: 启动期健康度全链路
// 对应: tasks.md §7 T7.1 + spec.md §4 E2E 1 + closure-checklist.md 闭环 1
//
// 验证:
//   1. 启动应用 → LogFilterBar 渲染
//   2. 10 source 全部有 data-testid="source-health-dot-{source}" 圆点
//   3. 所有圆点 data-status="healthy"（联通 API 返回全 healthy）
//   4. SourceHealthBanner 不显示（无 unhealthy/idle 源）
//   5. 联通 API 响应 < 200ms（spec §7.1 性能基线）
//
// 依赖: Vite dev (127.0.0.1:1420) + Axum (127.0.0.1:18080) 已由 dev-service.sh 启动
// 视觉证据: logs/e2e-1-connectivity.png

import { test, expect, type Page } from '@playwright/test';

const ALL_SOURCES = [
  'axum', 'scanner', 'db', 'asset', 'plugin',
  'aigc', 'http', 'diagnostic', 'sse', 'workbench',
] as const;

test.describe('E2E 1: 启动期健康度全链路', () => {
  test('联通完成后 10 source 全部 healthy + Banner 不显示', async ({ page }: { page: Page }) => {
    // 1. 启动联通 API 响应时间测量（在 page.goto 之前发起）
    const connectivityStart = Date.now();
    const apiRes = await page.request.get('http://127.0.0.1:18080/api/diagnostics/connectivity');
    const apiElapsedMs = Date.now() - connectivityStart;
    expect(apiRes.status()).toBe(200);
    const body = await apiRes.json();
    expect(body.sources).toBeDefined();
    // spec §7.1: 联通 API 响应 < 200ms
    expect(apiElapsedMs, `联通 API 响应时间 ${apiElapsedMs}ms 超 200ms 基线`).toBeLessThan(200);

    // 2. 打开应用（默认路由 / 重定向到 /workbench，BottomPanel 默认 logs tab 激活）
    await page.goto('/');
    // 3. 等待 2s（useSourceHealth 1s 延迟 + 联通响应 + 渲染）
    await page.waitForTimeout(2000);

    // 4. 找到 LogFilterBar
    const filterBar = page.getByTestId('log-filter-bar');
    await expect(filterBar).toBeVisible({ timeout: 10_000 });

    // 5. 断言 10 source 按钮全部存在
    for (const src of ALL_SOURCES) {
      await expect(
        page.getByTestId(`log-source-toggle-${src}`),
        `log-source-toggle-${src} 应存在`,
      ).toBeVisible();
    }

    // 6. 断言 10 source 圆点全部存在 + data-status="healthy"
    for (const src of ALL_SOURCES) {
      const dot = page.getByTestId(`source-health-dot-${src}`);
      await expect(dot, `source-health-dot-${src} 应存在`).toBeVisible();
      await expect(
        dot,
        `${src} 圆点应 data-status="healthy"（联通 API 全 healthy）`,
      ).toHaveAttribute('data-status', 'healthy');
    }

    // 7. SourceHealthBanner 不显示（无 idle/unhealthy 源）
    await expect(
      page.getByTestId('source-health-banner'),
      '启动期无异常源，SourceHealthBanner 不应渲染',
    ).toHaveCount(0);

    // 8. 截图保留证据
    await page.screenshot({
      path: 'logs/e2e-1-connectivity.png',
      fullPage: false,
    });
  });
});
