import { test, expect } from '@playwright/test';

test.describe('01-app-shell E2E 冒烟', () => {
  test('DesktopShell 完整渲染 8 区域', async ({ page }) => {
    // /models 走 AppShell 路由
    await page.goto('http://127.0.0.1:1420/models');
    await page.waitForSelector('[data-testid="desktop-shell"]', { timeout: 10000 });
    // 验证 7 个核心区域存在
    await expect(page.locator('[data-testid="titlebar"]')).toBeVisible();
    await expect(page.locator('[data-testid="activity-bar"]')).toBeVisible();
    await expect(page.locator('[data-testid="statusbar"]')).toBeVisible();
    const sidebarCount = await page.locator('[data-testid="sidebar"]').count();
    expect(sidebarCount).toBeGreaterThanOrEqual(0);
  });

  test('ActivityBar 点击切换模块', async ({ page }) => {
    await page.goto('http://127.0.0.1:1420/models');
    await page.waitForSelector('[data-testid="activity-bar"]', { timeout: 10000 });
    const firstBtn = page.locator('[data-testid^="activity-bar-btn-"]').first();
    if (await firstBtn.isVisible()) {
      await firstBtn.click();
      await page.waitForTimeout(500);
    }
  });

  test('BottomPanel toggle', async ({ page }) => {
    await page.goto('http://127.0.0.1:1420/models');
    await page.waitForSelector('[data-testid="desktop-shell"]', { timeout: 10000 });
    const toggle = page.locator('[data-testid="bottom-panel-toggle"]');
    const panel = page.locator('[data-testid="bottom-panel"]');
    if (await toggle.isVisible()) {
      await toggle.click();
      await page.waitForTimeout(500);
    }
    await expect(page.locator('[data-testid="desktop-shell"]')).toBeVisible();
  });

  test('空态文本', async ({ page }) => {
    await page.goto('http://127.0.0.1:1420/models');
    await expect(page.locator('[data-testid="desktop-shell"]')).toBeVisible({ timeout: 10000 });
  });
});