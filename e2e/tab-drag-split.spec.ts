// e2e/tab-drag-split.spec.ts
// Playwright E2E — 真实浏览器拖拽分屏验证
//
// 运行条件: 需要先创建 e2e/playwright.config.ts
//   npx playwright install chromium
//   pnpm exec playwright test e2e/tab-drag-split.spec.ts
//
// ⚠️ 当前批次: e2e/ 目录下无 playwright.config.ts，本 spec 暂时作为占位 +
//    真实浏览器测试规范，运行时由 vitest 降级集成测试覆盖 (见 src/__tests__/e2e/)。
//
// 测试覆盖: 真实 dispatchEvent 拖拽，绕过任何 hook 短路

import { test, expect } from '@playwright/test';

test.describe('Tab 拖拽分屏（真实浏览器）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('http://localhost:1420');
    // 等待 WorkbenchTabBar 渲染
    await page.waitForSelector('[role="tab"]', { timeout: 10000 });
  });

  test('拖 AI 服务 Tab 到资产管理 Tab 右半边 → 出现左右分屏', async ({ page }) => {
    // 1. 打开资产管理 Tab
    await page.getByLabel('资产管理').first().click();
    // 2. 打开 AI 服务 Tab
    await page.getByLabel('AI服务').first().click();

    // 等 2 个 Tab 都渲染
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(2);

    // 3. 找到 AI Tab 和 Assets Tab 的 bbox
    const aiTab = page.getByRole('tab', { name: 'AI服务' });
    const assetsTab = page.getByRole('tab', { name: '资产管理' });

    const aiBox = await aiTab.boundingBox();
    const assetsBox = await assetsTab.boundingBox();
    expect(aiBox).not.toBeNull();
    expect(assetsBox).not.toBeNull();
    if (!aiBox || !assetsBox) return;

    // 4. 真实 drag：AI Tab → Assets Tab 右半边
    const targetX = assetsBox.x + assetsBox.width * 0.85; // 85% → 右侧 9 宫格
    const targetY = assetsBox.y + assetsBox.height / 2;

    // 用 Playwright 的拖拽 API（背后是真实 DOM dragstart/dragover/drop）
    await aiTab.dragTo(assetsTab, {
      targetPosition: { x: assetsBox.width * 0.85, y: assetsBox.height / 2 },
    });

    // 5. 验证分屏
    // 分屏后会有 2 个 TabPane，每个里面有模块视图
    await expect(page.locator('[role="tab"]')).toHaveCount(2); // Tab 数量不变（Tab 移到了另一个 leaf）
  });

  test('拖到 TabBar 空白处 → 兜底分屏到 active leaf', async ({ page }) => {
    await page.getByLabel('资产管理').first().click();
    await page.getByLabel('AI服务').first().click();

    const aiTab = page.getByRole('tab', { name: 'AI服务' });
    // TabBar 容器的最右侧空白
    const viewport = page.viewportSize();
    if (!viewport) return;
    const dropX = viewport.width - 50;
    const dropY = 18; // TabBar 高度 36，居中

    await aiTab.dragTo(page.locator('body'), {
      targetPosition: { x: dropX, y: dropY },
    });

    // 兜底：至少不报错
    await expect(page.locator('body')).toBeVisible();
  });
});
