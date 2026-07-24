// playwright.config.ts
// 19-source-health-monitor §7 E2E — Playwright 顶层配置
// 设计要点:
//   - baseURL 复用 dev Vite (127.0.0.1:1420) — 不启动新服务（保护 dev-service.sh 既有进程）
//   - webServer: undefined — 显式禁用 Playwright webServer，依赖外部 dev 服务
//   - 用例目录: ./e2e/*.spec.ts（与既有 tab-drag-split.spec.ts 并列）
//   - 截图目录: ./logs（项目惯例，e2e 视觉证据沉淀）
//   - reporter: 'list'（行内输出，便于在 CI 抓取日志）
//
// 运行方式（任一）：
//   pnpm exec playwright test e2e-1-connectivity
//   pnpm exec playwright test e2e/e2e-1-connectivity.spec.ts
//   pnpm exec playwright test                     # 全部 3 个 + tab-drag-split

import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  // e2e 目录作为 testDir（与既有 e2e/tab-drag-split.spec.ts 并列）
  testDir: './',
  testMatch: /(e2e|docs\/specs\/changes\/.*screenshots).*\.spec\.ts$/,

  // E2E 1-2/3 含 35s+ 长等待，timeout 放宽到 120s
  timeout: 120_000,
  expect: { timeout: 15_000 },

  // 串行：避免 SSE 副作用互相干扰
  fullyParallel: false,
  workers: 1,

  // 报告器：list 模式便于直接抓日志
  reporter: 'list',

  outputDir: './logs/playwright-artifacts',

  use: {
    baseURL: 'http://127.0.0.1:1420',
    headless: true,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    viewport: { width: 1280, height: 800 },
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  // 🛑 显式禁用 webServer：复用现有 dev-service.sh 启动的 Vite (1420) + Axum (18080)
  // 修改此配置会破坏主上下文持有服务的契约，禁止 enable webServer
  webServer: undefined,
});
