// e2e/e2e-03-shortcut-modules.spec.ts
// 00-01-foundation E2E-03: ⌘1~⌘9 模块切换（PC 用 Control 触发，平台兼容）
// 验证 keybindingRegistry 的 module.switch.{1..9} 真的触发 store 切换
// AppShell 渲染 /models 路由（含完整 ActivityBar + 8 个模块按钮）

import { test, expect, type Page } from '@playwright/test';

test.describe('00-01 E2E-03: 快捷键 ⌘1~⌘9 模块切换', () => {
  test('Control+2 切换到第 2 个模块（资产→AI 服务）', async ({ page }: { page: Page }) => {
    await page.goto('http://127.0.0.1:1420/models');
    await page.waitForSelector('[data-testid="desktop-shell"]', { timeout: 10_000 });
    await page.waitForSelector('[data-testid="activity-bar"]', { timeout: 10_000 });

    await page.locator('body').click();
    await page.keyboard.down('Control');
    await page.keyboard.press('2');
    await page.keyboard.up('Control');
    await page.waitForTimeout(300);

    const targetBtn = page.locator('[data-module-index="2"]');
    await expect(targetBtn).toHaveAttribute('aria-current', 'true');

    await page.screenshot({ path: 'logs/e2e-03-shortcut-modules.png', fullPage: false });
  });

  test('Control+3 切换到第 3 个模块（资产→任务队列）', async ({ page }: { page: Page }) => {
    await page.goto('http://127.0.0.1:1420/models');
    await page.waitForSelector('[data-testid="activity-bar"]', { timeout: 10_000 });
    await page.locator('body').click();
    await page.keyboard.down('Control');
    await page.keyboard.press('3');
    await page.keyboard.up('Control');
    await page.waitForTimeout(300);
    await expect(page.locator('[data-module-index="3"]')).toHaveAttribute('aria-current', 'true');
  });

  test('Control+9 超过模块数时不崩溃（边界）', async ({ page }: { page: Page }) => {
    await page.goto('http://127.0.0.1:1420/models');
    await page.waitForSelector('[data-testid="desktop-shell"]', { timeout: 10_000 });
    await page.locator('body').click();
    await page.keyboard.down('Control');
    await page.keyboard.press('9');
    await page.keyboard.up('Control');
    await page.waitForTimeout(300);
    await expect(page.locator('[data-testid="desktop-shell"]')).toBeVisible();
  });
});