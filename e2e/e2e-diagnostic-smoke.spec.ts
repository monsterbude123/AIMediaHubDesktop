// e2e/e2e-diagnostic-smoke.spec.ts
// 02-diagnostic 收尾 — E2E 冒烟骨架 (5 个基础 Playwright 测试)
//
// 验证:
//   1. HealthGrid 加载后渲染 6 张卡片
//   2. 点击异常卡片 → RightPanel 加载详情
//   3. 导出诊断报告按钮可点击
//   4. BottomPanel 诊断 Tab 切换
//   5. SettingsPage 诊断滑块正常加载
//
// 依赖: Vite dev (127.0.0.1:1420) + Axum (127.0.0.1:18080) 已由 dev-service.sh 启动

import { test, expect } from '@playwright/test';

test.describe('02-diagnostic 冒烟', () => {
  test('HealthGrid 加载后渲染 6 张卡片', async ({ page }) => {
    await page.goto('/workbench');
    // 通过 ActivityBar 切换到诊断模块
    await page.click('button[aria-label="诊断监控"]');
    await page.waitForSelector('[data-testid="health-grid"]');
    const cards = page.locator('[data-testid^="health-card-"]');
    await expect(cards).toHaveCount(6);
  });

  test('点击异常卡片 → RightPanel 加载详情', async ({ page }) => {
    await page.goto('/workbench');
    await page.click('button[aria-label="诊断监控"]');
    const errorCard = page.locator('[data-status="red"]').first();
    if (await errorCard.isVisible()) {
      await errorCard.click();
      await expect(page.locator('[data-testid="diagnostic-rightpanel"]')).toBeVisible();
    }
  });

  test('导出诊断报告按钮可点击', async ({ page }) => {
    await page.goto('/workbench');
    await page.click('button[aria-label="诊断监控"]');
    await expect(page.locator('[data-testid="diagnostic-tool-export"]')).toBeEnabled();
  });

  test('BottomPanel 诊断 Tab 切换', async ({ page }) => {
    await page.goto('/workbench');
    await page.click('button[aria-label="诊断监控"]');
    // 点击 Issues 标签
    await page.click('[data-testid="diag-tab-content-issues"]');
    await expect(page.locator('[data-testid="diagnostic-bottom-tab"]')).toBeVisible();
  });

  test('SettingsPage 诊断滑块正常加载', async ({ page }) => {
    await page.goto('/workbench');
    // 通过 ActivityBar 切换到系统设置
    await page.click('button[aria-label="系统设置"]');
    // 验证 "源活跃度阈值" 配置区域可见
    await expect(page.locator('section').filter({ hasText: '源活跃度阈值' })).toBeVisible();
    // 验证滑块 input[type="range"] 存在
    const slider = page.locator('section').filter({ hasText: '源活跃度阈值' }).locator('input[type="range"]');
    await expect(slider).toBeVisible();
  });
});
