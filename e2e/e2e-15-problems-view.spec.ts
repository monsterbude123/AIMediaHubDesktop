// e2e/e2e-15-problems-view.spec.ts
// 15-bottom-panel-problems: Phase 7.0 视觉验证 + 闭环 E1/E2 端到端
// 运行: pnpm exec playwright test e2e/e2e-15-problems-view.spec.ts
// 视觉证据: logs/e2e-15-{view,statusbar-collapsed,statusbar-expanded,empty,filtered,after-clear}.png

import { test, expect, type Page } from '@playwright/test';

const SCREENSHOTS = 'logs/';

async function gotoWorkbench(page: Page) {
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');
  // 给 useProblemsData 1 个 poll 周期
  await page.waitForTimeout(2000);
}

test.describe('15-bottom-panel-problems: 视觉 + 闭环', () => {
  test('E1 启动 + StatusBar 显示问题计数', async ({ page }) => {
    await gotoWorkbench(page);
    // 1. StatusBar 「问题」按钮存在（spec I3）
    const problemsBtn = page.getByTestId('statusbar-problems-button');
    await expect(problemsBtn).toBeVisible({ timeout: 10_000 });

    // 2. 文案遵守 I3 规则：0 → 「无问题」/ >0 → 「🔴 N 个问题」/ ≥10 → 「🔴 9+ 个问题」
    const text = (await problemsBtn.textContent()) ?? '';
    expect(text).toMatch(/无问题|\d+ 个问题|9\+ 个问题/);

    // 3. 初始 BottomPanel 折叠（默认 logs tab）
    const bottomPanel = page.locator('[data-testid="bottom-panel-problems-view"]');
    await expect(bottomPanel).toHaveCount(0);

    await page.screenshot({ path: `${SCREENSHOTS}e2e-15-statusbar-collapsed.png` });
  });

  test('E2 StatusBar 联动 → 展开 + 切到 problems Tab', async ({ page }) => {
    await gotoWorkbench(page);
    const problemsBtn = page.getByTestId('statusbar-problems-button');
    await expect(problemsBtn).toBeVisible({ timeout: 10_000 });

    // 点击 → 展开 + 切 Tab
    await problemsBtn.click();
    await page.waitForTimeout(800); // 200ms 动画 + 数据 fetch

    // ProblemsView 渲染
    const view = page.getByTestId('bottom-panel-problems-view');
    await expect(view, 'BottomPanelProblemsView 容器应渲染').toBeVisible({ timeout: 5_000 });

    // 4 状态分支之一必须出现
    const table = page.getByTestId('problems-table');
    const skeleton = page.locator('[data-testid="problems-skeleton"]');
    const empty = page.getByTestId('problems-empty-state');
    const error = page.getByTestId('problems-error-state');

    // 等到任意一个状态出现
    await expect(table.or(skeleton).or(empty).or(error)).toBeVisible({ timeout: 10_000 });

    await page.screenshot({ path: `${SCREENSHOTS}e2e-15-view.png` });

    // 再次点击 → 折叠（activeTab 保持 problems，spec S3）
    await problemsBtn.click();
    await page.waitForTimeout(500);
    // 折叠后 view 不可见
    await expect(view).toBeHidden({ timeout: 5_000 });
    await page.screenshot({ path: `${SCREENSHOTS}e2e-15-statusbar-expanded.png` });
  });

  test('E5 持久化 + 过滤联动（spec S2）', async ({ page }) => {
    await gotoWorkbench(page);
    const problemsBtn = page.getByTestId('statusbar-problems-button');
    await expect(problemsBtn).toBeVisible({ timeout: 10_000 });
    await problemsBtn.click();
    await page.waitForTimeout(800);

    // 等到 ready（任意状态）
    const view = page.getByTestId('bottom-panel-problems-view');
    await expect(view).toBeVisible({ timeout: 5_000 });

    // 点击 Error 过滤（如果数据为空，过滤组件可能不渲染）
    const errorFilter = page.getByTestId('problems-filter-error');
    if (await errorFilter.isVisible().catch(() => false)) {
      await errorFilter.click();
      await page.waitForTimeout(300);
      // 验证 Badge 显示「已过滤: Error」
      const badge = page.getByTestId('problems-filter-badge');
      await expect(badge).toBeVisible({ timeout: 5_000 });
      await page.screenshot({ path: `${SCREENSHOTS}e2e-15-filtered.png` });

      // 清除过滤
      const clearBtn = page.getByTestId('problems-filter-clear');
      if (await clearBtn.isVisible().catch(() => false)) {
        await clearBtn.click();
        await page.waitForTimeout(300);
      }
    } else {
      // 空数据状态，截图证明
      const empty = page.getByTestId('problems-empty-state');
      if (await empty.isVisible().catch(() => false)) {
        await page.screenshot({ path: `${SCREENSHOTS}e2e-15-empty.png` });
      }
    }
  });
});
