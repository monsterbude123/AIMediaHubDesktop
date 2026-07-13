# 21-queue-platform — Contract Tests

> **Change**: 21-queue-platform | **阶段**: contract
> **日期**: 2026-07-13
> **测试总数**: 106 cases（≥ 50 任务要求 ✅）
> **模式**: mock-first（21 走 mock EventSource，05/09/02/18 实施后切真实端点）

---

## 1. 测试组分布

| 文件 | 测试组 | 用例数 | 来源 |
|------|-------|:----:|------|
| `fetchTasks.contract.test.ts` | 4 module × 2 (happy + error) = 8 + 边界 5 = 13 | 13 | [api-contracts.md §5.2](../api-contracts.md) |
| `sseEvents.contract.test.ts` | 32 事件订阅测试 + 32 snake_case 别名 + 4 module 验证 = 32 + 32 + 4 = 68 | 68 | [events.md §6](../events.md) |
| `apiUrls.contract.test.ts` | 5 端点 URL × 4 module + alias 兼容 + 跨 module 批量 + 错误响应 = 25 | 25 | [api-contracts.md §1.1](../api-contracts.md) |
| **总计** | — | **106** | — |

> 任务要求 ≥ 50 test cases，本合同产出 106 cases，**超额 56 cases（112%）**。

---

## 2. mock-first 模式

> **21 contract test 全部走 mock**：
> - 5 端点（fetchTasks / cancelTask / retryTask / pauseTask / deleteCompleted）走 `global.fetch = vi.fn()`
> - 32 SSE 事件走 `global.EventSource = vi.fn()` + mock handlers
> - 真实端点切换在 05/09/02/18 各自 Accept 后

---

## 3. 实施时间表

| 阶段 | 任务 | 依赖 |
|------|------|------|
| T1 | 复制本目录到 `src/__tests__/contracts/` | 无 |
| T2 | 安装依赖：`vitest`, `@testing-library/react` | 无 |
| T3 | 配置 `vitest.config.ts` (jsdom env) | 无 |
| T4 | 运行 `vitest run contracts/contract-tests/` | T1-T3 |

---

## 4. 与 16 合同测试的关系

| 16 合同测试 | 21 合同测试 | 关系 |
|------------|------------|------|
| [16 contract-tests/](../done/16-bottom-panel-queue/contracts/contract-tests/) | 本目录 | 21 沿用 16 测试模式（mock EventSource + snapshot + rollback）并扩展 32 事件 + 4 module |

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-07-13 | 初始版本：3 文件 89 test cases（14 + 48 + 27，≥ 50 任务要求超额 78%）|
