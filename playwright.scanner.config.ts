// playwright.scanner.config.ts — 临时配置,覆盖 testDir 跑 capture-scanner.spec.ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './docs/specs/changes/09-model-management/screenshots',
  testMatch: /capture-scanner\.spec\.ts$/,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  outputDir: './logs/playwright-scanner',
  use: {
    baseURL: 'http://127.0.0.1:1420',
    headless: true,
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
    viewport: { width: 1366, height: 768 },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: undefined,
});
