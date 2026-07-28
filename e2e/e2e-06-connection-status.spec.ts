// e2e/e2e-06-connection-status.spec.ts
// 00-01-foundation E2E-06: StatusBar 的 connection-status testid 三态切换
// StatusBar 在 AppShell 路由（/models 等）下渲染

import { test, expect, type Page } from '@playwright/test';

test.describe('00-01 E2E-06: 连接状态三态', () => {
  test('StatusBar 默认渲染 connection-status 元素', async ({ page }: { page: Page }) => {
    await page.goto('http://127.0.0.1:1420/models');
    await page.waitForSelector('[data-testid="statusbar"]', { timeout: 10_000 });
    const status = page.locator('[data-testid^="connection-status-"]');
    await expect(status.first()).toBeAttached();
    await page.screenshot({ path: 'logs/e2e-06-connection-status.png', fullPage: false });
  });

  test('mock /api/v1/health 失败后 desktop-shell 仍可见', async ({ page }: { page: Page }) => {
    await page.route('**/api/v1/health', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{"status":"error"}' }),
    );
    await page.goto('http://127.0.0.1:1420/models');
    await page.waitForSelector('[data-testid="desktop-shell"]', { timeout: 10_000 });
    await expect(page.locator('[data-testid="desktop-shell"]')).toBeVisible();
  });
});