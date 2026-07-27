// e2e/e2e-system-settings-2-cross-tab.spec.ts
// 00-04-system-settings E2E #2 — 跨标签页同步
// Authority: docs/specs/changes/00-04-system-settings/spec.md E2E Checklist #2 + Acceptance #3
//
// 流程:
//   1. tab A 打开 Settings → 修改 agent.default_model 为新值
//   2. tab B 同步打开 Settings（context.newPage）
//   3. tab A 修改后，tab B 应在 500ms 内通过 storage event → reloadFromApi 反映新值
//
// 跨标签页同步机制（00-04-system-settings B2）:
//   - setSetting 成功后写入 localStorage 'settings:broadcast'
//   - 其他 tab 通过 window 'storage' 事件接收信号
//   - 触发 reloadFromApi() 拉取最新值（避免回环）
//   - 4 边界处理：key 不匹配 / null / 非法 JSON / payload 缺字段

import { test, expect } from '@playwright/test';

test.describe('00-04-system-settings #2 跨标签页同步', () => {
  test('tab A 修改 agent.default_model → tab B 500ms 内反映新值', async ({ context }) => {
    const newModel = `gpt-4o-cross-tab-${Date.now()}`;

    // 1. tab A 打开 Settings
    const tabA = await context.newPage();
    await tabA.goto('/');
    await tabA.waitForSelector('[data-testid="desktop-shell"]', { timeout: 10000 });
    await tabA.click('button[aria-label="系统设置"]');
    await tabA.waitForSelector('[data-testid="system-settings-page"]', { timeout: 10000 });

    // 2. 切到 Agent 分类
    await tabA.click('button:has-text("Agent")');
    await tabA.waitForTimeout(300);

    // 3. tab A 打开新 tab B（先打开再设置 — 这样能监听 storage 事件）
    const tabB = await context.newPage();
    await tabB.goto('/');
    await tabB.waitForSelector('[data-testid="desktop-shell"]', { timeout: 10000 });
    await tabB.click('button[aria-label="系统设置"]');
    await tabB.waitForSelector('[data-testid="system-settings-page"]', { timeout: 10000 });
    await tabB.click('button:has-text("Agent")');
    await tabB.waitForTimeout(500);

    // 4. tab A 修改 agent.default_model
    const modelInputA = tabA.locator('input[type="text"]').first();
    await modelInputA.fill(newModel);
    // 触发 blur 确保 input 失焦 → 触发 React onChange → setSetting
    await modelInputA.blur();
    await tabA.waitForTimeout(300);

    // 5. tab B 在 500ms 内反映新值（通过 storage event → reloadFromApi）
    const modelInputB = tabB.locator('input[type="text"]').first();
    await expect(modelInputB).toHaveValue(newModel, { timeout: 500 });

    // 清理
    await tabA.close();
    await tabB.close();
  });
});
