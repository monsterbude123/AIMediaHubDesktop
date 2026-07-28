// e2e/e2e-05-recent-items.spec.ts
// 00-01-foundation E2E-05: 欢迎页最近打开列表（空记录隐藏 / 加载骨架屏）

import { test, expect, type Page } from '@playwright/test';

test.describe('00-01 E2E-05: 欢迎页最近打开列表', () => {
  test('欢迎页 recent items 容器存在（无数据时不渲染）', async ({ page }: { page: Page }) => {
    await page.goto('http://127.0.0.1:1420/workbench');
    await page.waitForSelector('[data-testid="welcome-content"]', { timeout: 10_000 });

    const container = page.locator('[data-testid="welcome-recent-items"]');
    await expect(container).toBeAttached();

    const items = await page.locator('[data-testid="recent-item"]').count();
    expect(items).toBe(0);

    await page.screenshot({ path: 'logs/e2e-05-recent-items.png', fullPage: false });
  });

  test('"最近打开"标题不显示（空数据态）', async ({ page }: { page: Page }) => {
    await page.goto('http://127.0.0.1:1420/workbench');
    await page.waitForSelector('[data-testid="welcome-content"]', { timeout: 10_000 });
    const heading = page.locator('[data-testid="welcome-recent-items"] >> text=最近打开');
    await expect(heading).toHaveCount(0);
  });
});