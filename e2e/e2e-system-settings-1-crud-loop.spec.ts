// e2e/e2e-system-settings-1-crud-loop.spec.ts
// 00-04-system-settings E2E #1 — 单页 CRUD 闭环
// Authority: docs/specs/changes/00-04-system-settings/spec.md E2E Checklist #1 + Acceptance #2
//
// 流程:
//   1. 打开 Settings → 修改 ui.theme → 截图
//   2. F5 reload (硬刷新) → store 从 /api/v1/config 恢复值 → 截图
//   3. 验证主题值保持不变（来自 system_settings 表，不是 localStorage）
//
// 依赖: Vite dev (127.0.0.1:1420) + Axum (127.0.0.1:18080) 已由 dev-service.sh 启动

import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const SCREENSHOT_DIR = 'logs/system-settings-e2e';

test.describe('00-04-system-settings #1 CRUD 闭环', () => {
  test.beforeAll(() => {
    if (!fs.existsSync(SCREENSHOT_DIR)) {
      fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    }
  });

  test('修改 ui.theme → F5 reload → 值保持（来自后端 system_settings 表）', async ({ page }) => {
    // 1. 进 Settings
    await page.goto('/');
    await page.waitForSelector('[data-testid="desktop-shell"]', { timeout: 10000 });
    // 点击 ActivityBar 设置入口
    await page.click('button[aria-label="系统设置"]');
    await page.waitForSelector('[data-testid="system-settings-page"]', { timeout: 10000 });

    // 2. 切到"显示"分类（ui.theme 在 appearance）
    await page.click('button:has-text("显示")');
    await page.waitForTimeout(300);

    // 3. 修改 ui.theme 为 dark
    const themeSelect = page.locator('select').first();
    await themeSelect.selectOption('dark');
    await page.waitForTimeout(500); // 等待 API PUT + reloadFromApi

    // 4. 截图 #1（修改后）
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '1-after-edit.png'), fullPage: true });

    // 5. F5 reload（硬刷新，模拟重新初始化）
    await page.reload();
    await page.waitForSelector('[data-testid="system-settings-page"]', { timeout: 10000 });
    await page.click('button:has-text("显示")');
    await page.waitForTimeout(500);

    // 6. 截图 #2（reload 后）
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '2-after-reload.png'), fullPage: true });

    // 7. 验证主题值保持为 dark（来自后端 system_settings 表，非 localStorage）
    const themeSelectAfter = page.locator('select').first();
    await expect(themeSelectAfter).toHaveValue('dark');
  });
});
