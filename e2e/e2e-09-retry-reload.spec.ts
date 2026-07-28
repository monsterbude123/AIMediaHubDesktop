// e2e/e2e-09-retry-reload.spec.ts
// 00-01-foundation E2E-09: 点击重新加载 → 恢复

import { test, expect, type Page } from '@playwright/test';

test.describe('00-01 E2E-09: 重新加载恢复', () => {
  test('WelcomeContent 默认渲染 → 刷新后重新渲染', async ({ page }: { page: Page }) => {
    await page.goto('http://127.0.0.1:1420/workbench');
    await page.waitForSelector('[data-testid="welcome-content"]', { timeout: 10_000 });

    // 刷新页面
    await page.reload();
    await page.waitForSelector('[data-testid="welcome-content"]', { timeout: 10_000 });
    await expect(page.locator('[data-testid="welcome-content"]')).toBeVisible();

    await page.screenshot({ path: 'logs/e2e-09-retry-reload.png', fullPage: false });
  });
});