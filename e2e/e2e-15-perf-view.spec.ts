// e2e/perf-15-problems-view.spec.ts
// 性能验收: 15-bottom-panel-problems F3 简化压测
// 测量: LCP / CLS / FCP / DOMContentLoaded
import { test, expect } from '@playwright/test';

test('PERF 15 ProblemsView 性能指标', async ({ page }) => {
  const startTime = Date.now();

  await page.goto('/', { waitUntil: 'domcontentloaded' });

  // 等待 React mount
  await page.waitForSelector('[data-testid="statusbar-problems-button"]', { timeout: 15_000 });

  // 注入 PerformanceObserver 抓取 LCP/CLS/FCP
  const perfData = await page.evaluate(() => {
    return new Promise<{
      lcp: number | null;
      cls: number;
      fcp: number | null;
      ttfb: number | null;
      domContentLoaded: number;
      load: number;
    }>((resolve) => {
      let lcp: number | null = null;
      let cls = 0;
      let fcp: number | null = null;

      // LCP
      try {
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          if (entries.length > 0) {
            lcp = entries[entries.length - 1].startTime;
          }
        }).observe({ type: 'largest-contentful-paint', buffered: true });
      } catch (e) {
        // ignore
      }

      // CLS
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as PerformanceEntry[]) {
            const layoutShift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean };
            if (!layoutShift.hadRecentInput) {
              cls += layoutShift.value;
            }
          }
        }).observe({ type: 'layout-shift', buffered: true });
      } catch (e) {
        // ignore
      }

      // FCP
      try {
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const fpEntry = entry as PerformanceEntry & { name: string };
            if (fpEntry.name === 'first-contentful-paint') {
              fcp = fpEntry.startTime;
            }
          }
        }).observe({ type: 'paint', buffered: true });
      } catch (e) {
        // ignore
      }

      // 给 PerformanceObserver 时间收集
      setTimeout(() => {
        const navEntry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
        resolve({
          lcp,
          cls,
          fcp,
          ttfb: navEntry ? navEntry.responseStart : null,
          domContentLoaded: navEntry ? navEntry.domContentLoadedEventEnd : 0,
          load: navEntry ? navEntry.loadEventEnd : 0,
        });
      }, 3000);
    });
  });

  console.log('PERF_DATA:', JSON.stringify(perfData, null, 2));

  // 点击 StatusBar 展开 ProblemsView
  const problemsBtn = page.getByTestId('statusbar-problems-button');
  await problemsBtn.click();
  await page.waitForTimeout(1500);

  // 验证渲染
  const view = page.getByTestId('bottom-panel-problems-view');
  await expect(view).toBeVisible({ timeout: 5_000 });

  // 截图
  await page.screenshot({ path: 'logs/accept-15-perf-view.png', fullPage: false });

  const totalTime = Date.now() - startTime;
  console.log('PERF_TOTAL_TIME_MS:', totalTime);

  // 性能预算断言
  // LCP < 2500ms (good)
  // CLS < 0.1 (good)
  // FCP < 1800ms (good)
  expect(perfData.lcp, `LCP=${perfData.lcp}ms (应 < 2500ms)`).toBeLessThan(2500);
  expect(perfData.cls, `CLS=${perfData.cls} (应 < 0.1)`).toBeLessThan(0.1);
});
