# Proposal: 14-bottom-panel-output

> **Change**: 14-bottom-panel-output | **阶段**: proposal | **日期**: 2026-07-09
> **协调**: 11-bottom-panel-shared | **依赖**: 05-task-queue, 10-app-shell

---

## Why

当前 BottomPanel 的 Output Tab 仅是 `OutputPlaceholder`（一行"输出面板预留"），而 02/05/07/09 等多个模块都将产生任务执行详情（stdout/stderr/progress）。各模块各自实现会重复造轮子、样式/交互碎片化，且**用户明确要求**："做成通用的任务执行详情，后续会有很多模块的详细会在这里进行接入"。

## What

实现**通用任务执行详情查看器**。任何模块通过 `registerOutputTarget(type, fetcher)` 注册后，均可在 BottomPanel 的 Output Tab 中以统一的多通道 + 时间线方式查看历史输出。**与 queue Tab 的差异**：queue 是"列表/状态"，output 是"单目标详情"，两者正交。

## Capabilities（可验证）

| # | 能力 | 验证方式 |
|---|------|----------|
| C1 | 通用 Output 端点 `GET /api/output/{target_type}/{target_id}` | API 集成测试 |
| C2 | 流式追加 `POST /api/output/{target_type}/{target_id}/append` | API 集成测试 |
| C3 | 多通道视图（stdout/stderr/progress 切换） | 组件测试 |
| C4 | 时间线视图（按 timestamp 升序 + 时间范围过滤） | E2E |
| C5 | 上下文感知（选中目标对象自动 fetch） | 组件测试 |
| C6 | `registerOutputTarget(type, fetcher)` 注册机制 | 单元测试 + PoC 接入 |
| C7 | 统一 envelope `{type, target_id, timestamp, channel, content}` | Schema 校验 |
| C8 | 至少 1 个 PoC 接入方（推荐 02-ai-services） | 端到端 demo |

## Non-Goals

- ❌ 实时流式订阅（仅历史查询；V2 评估 SSE）
- ❌ Output 跨重启持久化（复用 05 的 SQLite 表，不单独设计）
- ❌ Output 全文搜索（搜索在 12-logs 实现）
- ❌ 与 05 任务状态机联动（保持独立，避免耦合）
- ❌ 实时进度条推送（progress channel 只存历史值）

## Impact

| 对象 | 影响 | 处理 |
|------|------|------|
| 02-ai-services | 推荐 PoC 接入 | `registerOutputTarget('ai-service', fetcher)` |
| 05-task-queue | 共享 task_id→output 映射 | 复用 05 基础表 |
| 09/后续模块 | 零侵入扩展 | 注册即可 |
| 11-bottom-panel-shared | 占用 1/5 Tab 位 | 已规划 |

## Out of Scope

- 终端交互（→ 13-terminal PTY）
- 日志查询/搜索（→ 12-logs）
- 诊断问题列表（→ 15-problems）

## 通用性设计原则

1. **最小通用 schema + 扩展点**：共用 envelope（`type/target_id/timestamp/channel/content`），自定义字段放 `content.metadata`
2. **注册机制而非硬编码**：`registerOutputTarget(type, fetcher)` 接入，零修改核心组件
3. **渲染与数据解耦**：OutputContent 只接收统一 envelope，渲染策略由注册的 fetcher 决定
4. **避免与 queue 重叠**：queue 列表 / output 详情，正交职责
5. **共享 TabDataSource 抽象**：与 11 协调 change 的 §3 规范对齐（`fetch/subscribe/clear`）

---

## DECISIONS

- **架构**：注册中心 + 统一 envelope + 通用渲染层
- **PoC 接入方**：02-ai-services（最具代表性，含 stdout/stderr/progress 三通道）
- **后端**：复用 05-task-queue 的 SQLite 持久化，新增 `output_entries` 表（见 05 schema 扩展）
- **前端**：替换 `OutputPlaceholder` → `OutputContent` 组件，订阅 `panelStore.activeOutputTarget`
- **数据流**：模块调用 `registerOutputTarget` → 模块内 `append()` 写入 → 前端 `fetch()` 拉取
- **不做实时流**：V1 仅历史查询，性能/复杂度更低

## OPEN QUESTIONS

- PoC 接入哪个模块（02-ai-services 还是 09-?）待 spec 阶段确认
- V2 是否升级为 SSE 流式（需评估 05 任务队列 SSE 复用度）
