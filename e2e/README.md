// e2e/README.md
// 10-app-shell 增量批次 T30 — 端到端验收（4 场景）
//
// 状态: 降级为 vitest 集成测试 (P0 任务已 PASS 闭环)
// 降级原因:
//   1. 项目未配置 playwright.config.ts (无 baseURL, 无 webServer, 无 reporter)
//   2. e2e/ 目录在本批次前不存在
//   3. 增量批次任务说明: "若 Playwright 未配置，T30 可以简化为集成测试（vitest + Testing Library），但需在 Completion Report 中说明降级原因"
//
// 后续：待创建 playwright.config.ts 后，可将下述集成测试改写为 Playwright spec。
// 文件: src/__tests__/e2e/scenarios.test.tsx (在 src 目录内，由 vitest 接管)
//
// 覆盖的 4 个 E2E 场景（来自 tasks.md T30 + spec §15.7 S8~S10）:
//   E1: tab-dnd 场景 — 拖拽 AI 服务 Tab 到资产管理 Tab 右侧 → 出现左右分屏
//   E2: settings-page 场景 — 关闭诊断开关 → 重新加载 → diagnostic 图标不显示
//   E3: diagnostic-toggle 场景 — 切换 diagnostic 开关 → ActivityBar 实时响应
//   E4: responsive-config 场景 — 切换 dark/light theme + Sidebar 宽度调整
