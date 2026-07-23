// e2e/e2e-app-shell-smoke.spec.ts
// 01-app-shell 冒烟测试 — DesktopShell 基础渲染 + ActivityBar 切换 + BottomPanel toggle + 空态
//
// 验证:
//   1. 页面加载后 TitleBar / ActivityBar / StatusBar 完整渲染
//   2. ActivityBar 按钮点击切换模块
//   3. BottomPanel 折叠/展开
//   4. 空态占位文本渲染
//
// 依赖: Vite dev (127.0.0.1:1420) + Axum (127.0.0.1:18080) 已由 dev-service.sh 启动

import { test, expect } from '@playwright/test';

test.describe('01-app-shell 冒烟', () => {
  test('页面加载后 DesktopShell 完整渲染', async ({ page }) => {
    await page.goto('/');
    // TitleBar: role="banner" + AIGC Media Hub 标题
    await expect(page.locator('header[role="banner"]')).toBeVisible();
    await expect(page.locator('header[role="banner"]')).toContainText('AIGC Media Hub');

    // ActivityBar: role="navigation"
    await expect(page.locator('nav[role="navigation"]')).toBeVisible();

    // StatusBar: role="contentinfo" + 版本号
    await expect(page.locator('[role="contentinfo"]')).toBeVisible();
    await expect(page.locator('[role="contentinfo"]')).toContainText('AIGC Media Hub');
  });

  test('ActivityBar 点击切换模块', async ({ page }) => {
    await page.goto('/');
    // 点击第一个 ActivityBar 图标按钮 (Non-Settings, aria-label 含模块名)
    const activityButtons = page.locator('nav[role="navigation"] button[aria-label]');
    const firstModuleBtn = activityButtons.first();
    await firstModuleBtn.click();
    // 验证 Sidebar 出现
    await expect(page.locator('aside[role="complementary"]').first()).toBeVisible();
  });

  test('BottomPanel toggle 折叠/展开', async ({ page }) => {
    await page.goto('/');
    // 折叠按钮: aria-label="折叠面板"
    const toggleBtn = page.locator('button[aria-label="折叠面板"]');
    await expect(toggleBtn).toBeVisible();

    // 初始状态应为展开，点击折叠
    await toggleBtn.click();
    // 验证 BottomPanel 的 tablist 仍存在（折叠后 header 还在）
    await expect(page.locator('[role="tablist"]').first()).toBeVisible();

    // 再次点击展开
    await toggleBtn.click();
  });

  test('空态渲染', async ({ page }) => {
    await page.goto('/');
    // 空态文本: "选择一个文件开始浏览"
    await expect(page.locator('text=选择一个文件开始浏览')).toBeVisible();
  });
});
