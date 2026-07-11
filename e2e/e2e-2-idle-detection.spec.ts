// e2e/e2e-2-idle-detection.spec.ts
// 19-source-health-monitor §7 E2E 2: 沉寂检测 + 反馈
// 对应: tasks.md §7 T7.2 + spec.md §4 E2E 2 + closure-checklist.md 闭环 2
//
// 验证:
//   1. 启动应用 + 联通完成
//   2. 通过 capture-phase listener 拦截 SCANNER 的 logs:log 事件（stopImmediatePropagation）
//   3. 先用 page.evaluate 派发一条 logs:log (source:scanner) 触发 lastSeen
//   4. 等待 35s（超 30s 阈值）
//   5. SCANNER 圆点 data-status="idle"（灰）
//   6. SourceHealthBanner 显示「SCANNER 已沉寂 \d+s」文案
//   7. 解除 mock + 派发一条 logs:log
//   8. 等待 1s：SCANNER 圆点应恢复 data-status="healthy"（绿）
//
// 视觉证据:
//   - logs/e2e-2-idle-detection-before.png（初始 healthy）
//   - logs/e2e-2-idle-detection-after.png（mock 35s 后 idle + banner 显示）

import { test, expect, type Page } from '@playwright/test';

test.describe('E2E 2: 沉寂检测 + 反馈', () => {
  test('SCANNER 沉寂 35s 后变 idle + Banner 显示沉寂文案', async ({ page }: { page: Page }) => {
    test.setTimeout(180_000); // 总耗时约 50s（2s 启动 + 35s 等待 + 1s 恢复 + 缓冲）

    // 1. 打开应用 + 等待联通完成
    await page.goto('/');
    await page.waitForTimeout(2000);
    await expect(page.getByTestId('log-filter-bar')).toBeVisible({ timeout: 10_000 });

    // 2. 截图：起始状态（10 source 圆点全 healthy）
    await page.screenshot({
      path: 'logs/e2e-2-idle-detection-before.png',
      fullPage: false,
    });

    // 3. 用 capture-phase 拦截器：阻断 SCANNER 的 logs:log 事件
    //    (useSourceHealth 在 bubble phase 监听，capture phase 拦截可阻断)
    await page.evaluate(() => {
      (window as unknown as { __scannerBlocker: ((e: Event) => void) | null }).__scannerBlocker = (e: Event) => {
        const ce = e as CustomEvent<{ source?: string }>;
        if (ce.detail?.source === 'scanner') {
          e.stopImmediatePropagation();
        }
      };
      window.addEventListener(
        'logs:log',
        (window as unknown as { __scannerBlocker: (e: Event) => void }).__scannerBlocker,
        true, // capture phase
      );

      // 4. 主动派发一条 SCANNER 日志，让 useSourceHealth 把 lastSeen 设为 now
      //    (后续真实 SSE 事件会被 capture-phase 拦截器阻断)
      window.dispatchEvent(
        new CustomEvent('logs:log', {
          detail: {
            id: 1,
            timestamp: new Date().toISOString(),
            level: 'info',
            source: 'scanner',
            message: '[e2e-mock] scanner alive',
          },
        }),
      );
    });

    // 5. 等待 35s（> 30s 阈值，让 useSourceHealth 5s timer 至少触发 1 次 idle 转换）
    // 阈值 30000ms + 5s timer 容差 + 余量 = 35s
    await page.waitForTimeout(35_000);

    // 6. 断言 SCANNER 圆点变 idle
    const scannerDot = page.getByTestId('source-health-dot-scanner');
    await expect(scannerDot, 'SCANNER 圆点应 data-status="idle"').toHaveAttribute(
      'data-status',
      'idle',
      { timeout: 5_000 },
    );

    // 7. 断言 SourceHealthBanner 显示「SCANNER 已沉寂 \d+s」文案
    const banner = page.getByTestId('source-health-banner');
    await expect(banner, 'SourceHealthBanner 应可见').toBeVisible({ timeout: 5_000 });
    await expect(
      banner,
      'Banner 应包含 SCANNER 已沉寂文案',
    ).toContainText(/SCANNER\s*已沉寂\s*\d+s/);

    // 8. 截图：沉寂状态（SCANNER 灰点 + Banner 显示「SCANNER 已沉寂 35s」）
    await page.screenshot({
      path: 'logs/e2e-2-idle-detection-after.png',
      fullPage: false,
    });

    // 9. 解除 mock + 派发一条 SCANNER 日志 → 应恢复 healthy
    await page.evaluate(() => {
      const blocker = (window as unknown as { __scannerBlocker: ((e: Event) => void) | null })
        .__scannerBlocker;
      if (blocker) {
        window.removeEventListener('logs:log', blocker, true);
        (window as unknown as { __scannerBlocker: ((e: Event) => void) | null }).__scannerBlocker =
          null;
      }
      window.dispatchEvent(
        new CustomEvent('logs:log', {
          detail: {
            id: 2,
            timestamp: new Date().toISOString(),
            level: 'info',
            source: 'scanner',
            message: '[e2e-mock] scanner recovered',
          },
        }),
      );
    });

    // 10. 等待 1s 让 React 重渲染
    await page.waitForTimeout(1_000);

    // 11. 断言 SCANNER 圆点恢复 healthy
    await expect(scannerDot, 'SCANNER 圆点应 data-status="healthy"').toHaveAttribute(
      'data-status',
      'healthy',
      { timeout: 5_000 },
    );
  });
});
