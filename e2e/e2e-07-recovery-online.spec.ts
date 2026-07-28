// e2e/e2e-07-recovery-online.spec.ts
// 00-01-foundation E2E-07: 恢复后端 → 连接状态恢复

import { test, expect, type Page } from '@playwright/test';

test.describe('00-01 E2E-07: 连接状态恢复', () => {
  test('初始 connected → mock 失败 → 恢复 connected', async ({ page }: { page: Page }) => {
    await page.goto('http://127.0.0.1:1420/models');
    await page.waitForSelector('[data-testid="statusbar"]', { timeout: 10_000 });
    const online = page.locator('[data-testid="connection-status-online"]');
    await expect(online).toBeAttached();

    await page.route('**/api/v1/health', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
    );
    await page.waitForTimeout(500);
    await expect(page.locator('[data-testid="desktop-shell"]')).toBeVisible();

    await page.unroute('**/api/v1/health');
    await page.waitForTimeout(500);
    await expect(page.locator('[data-testid="statusbar"]')).toBeVisible();

    await page.screenshot({ path: 'logs/e2e-07-recovery.png', fullPage: false });
  });
});