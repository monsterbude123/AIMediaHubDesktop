---
layer: fact
---

# Specs Index — AIGC Media Hub v3

> 最后更新: 2026-08-04
> 总览所有 change 模块的状态、计分、关键产物路径

---

## 活跃变更

| # | 变更 | 层级 | define | tasks | checklist | implement | review | 状态 |
|---|------|------|:---:|:---:|:---:|:---:|:---:|------|
| 00 | [00-01-foundation](changes/00-01-foundation/) | 基石层 | ✅ | ✅ | ✅ | ✅ dbe2a3e | ✅ **92/100** [计分卡（已归档）](../reports/archive/acceptance-scorecard-2026-07-25.md) | 🟢 已归档 |
| 01 | [00-02-app-shell](changes/00-02-app-shell/) | 基石层 | ✅ | ✅ | ✅ | ✅ 7e818a5 | ✅ | 🟢 已提交 |
| 02 | [00-03-diagnostic](changes/00-03-diagnostic/) | 基石层 | ✅ | ✅ | ✅ | ✅ 32dd7b3 | ✅ **92/100** [计分卡（已归档）](../reports/archive/acceptance-scorecard-2026-07-25.md) | 🟢 已归档 |
| 03 | [00-04-system-settings](changes/00-04-system-settings/) | 基石层 | ✅ | ✅ | ✅ | ✅ | ✅ 90/100 | 🟡 待 Accept |
| 04 | [00-05-task-queue](changes/00-05-task-queue/) | 基石层 | 🟡 Stub | — | — | — | — | 🟡 骨架 |
| 05 | [01-01-ai-services](changes/01-01-ai-services/) | 平台层 | 🟡 Stub | — | — | — | — | 🟡 骨架 |
| 06 | [01-02-tag-system](changes/01-02-tag-system/) | 平台层 | 🟡 Stub | — | — | — | — | 🟡 骨架 |
| 07 | [01-03-asset-management](changes/01-03-asset-management/) | 平台层 | ✅ | — | — | — | — | 🟡 骨架 |
| 08 | [01-04-mcp-tools](changes/01-04-mcp-tools/) | 平台层 | 🟡 Stub | — | — | — | — | 🟡 骨架 |
| 09 | [02-01-deepagents-infra](changes/02-01-deepagents-infra/) | 编排层 | 🟡 Stub | — | — | — | — | 🟡 骨架 |
| 10 | [03-01-plugin-system](changes/03-01-plugin-system/) | 应用层 | 🟡 Stub | — | — | — | — | 🟡 骨架 |
| 11 | [03-02-model-management](changes/03-02-model-management/) | 应用层 | ✅ | ✅ | ✅ | — | — | 🟢 Plan 完成 |
| 12 | [03-03-comfyui](changes/03-03-comfyui/) | 应用层 | 🟡 Stub | — | — | — | — | 🟡 骨架 |
| 13 | [03-04-aigc-capabilities](changes/03-04-aigc-capabilities/) | 应用层 | 🟡 Stub | — | — | — | — | 🟡 骨架 |
| 14 | [03-05-queue-platform](changes/03-05-queue-platform/) | 应用层 | ✅ | — | — | — | — | 🟡 骨架 |
| 15 | [03-06-bottom-panel](changes/03-06-bottom-panel/) | 应用层 | ✅ | — | — | — | — | 🟡 骨架 |

## 控制器

| # | 变更 | 说明 |
|---|------|------|
| — | [layout-revamp](changes/layout-revamp/) | 🟡 UI/UX 布局翻新（design/tasks/contracts 就绪，缺 define/spec） |
| — | ui-ux-refactor | 🗂 已归档 → [docs/archive/out/ui-ux-refactor/](../archive/out/ui-ux-refactor/) |

---

## 关键产物路径速查

### 00-01-foundation
- Spec: [spec.md](changes/00-01-foundation/spec.md)
- Define: [define.md](changes/00-01-foundation/define.md)
- Design: [design.md](changes/00-01-foundation/design.md)
- Tasks: [tasks.md](changes/00-01-foundation/tasks.md) — 11 组全 [x]
- Contracts: [contracts/](changes/00-01-foundation/contracts/) — 5 份（api-contracts / component-props / store-contracts / design-tokens / interaction-states / test-skeleton）
- Scorecard: 92/100（已归档 → [acceptance-scorecard-2026-07-25.md](../reports/archive/acceptance-scorecard-2026-07-25.md)）
- Module doc: [modules/00-01-foundation.md](../modules/00-01-foundation.md)

### 00-02-app-shell
- 代码: commit 7e818a5（纯前端，无后端）

### 00-03-diagnostic
- 代码: commit 32dd7b3（43 文件, 133 测试全绿）

### 00-04-system-settings
- Scorecard: 90/100 Review（[归档计分卡](../reports/archive/acceptance-scorecard-2026-07-29.md)）

### 00-05-task-queue
- Module doc: [modules/00-05-task-queue.md](../modules/00-05-task-queue.md)
- 代码: 前端 UI 已完成（26-ui-redesign），后端待实施

---

## 模块文档索引

| 模块 | 文档 |
|------|------|
| 00-01-foundation | [modules/00-01-foundation.md](../modules/00-01-foundation.md) |
| 00-02-app-shell | [modules/00-02-app-shell.md](../modules/00-02-app-shell.md) |
| 00-03-diagnostic | [modules/00-03-diagnostic.md](../modules/00-03-diagnostic.md) |
| 00-04-system-settings | [modules/00-04-system-settings.md](../modules/00-04-system-settings.md) |
| 00-05-task-queue | [modules/00-05-task-queue.md](../modules/00-05-task-queue.md) |
| 01-01-ai-services | [modules/01-01-ai-services.md](../modules/01-01-ai-services.md) |
| 01-02-tag-system | [modules/01-02-tag-system.md](../modules/01-02-tag-system.md) |
| 01-03-asset-management | [modules/01-03-asset-management.md](../modules/01-03-asset-management.md) |
| 03-01-plugin-system | [modules/03-01-plugin-system.md](../modules/03-01-plugin-system.md) |
| 03-02-model-management | [modules/03-02-model-management.md](../modules/03-02-model-management.md) |
| 03-03-comfyui | [modules/03-03-comfyui.md](../modules/03-03-comfyui.md) |
| 03-04-aigc-capabilities | [modules/03-04-aigc-capabilities.md](../modules/03-04-aigc-capabilities.md) |
| 03-05-queue-platform | [modules/03-05-queue-platform.md](../modules/03-05-queue-platform.md) |
| 03-06-bottom-panel-queue | [modules/03-06-bottom-panel-queue.md](../modules/03-06-bottom-panel-queue.md) |
| 03-06-bottom-panel-problems | [modules/03-06-bottom-panel-problems.md](../modules/03-06-bottom-panel-problems.md) |
| 00-00-shared-module | [modules/00-00-shared-module.md](../modules/00-00-shared-module.md) |

---

## 项目级架构文档

- [ARCHITECTURE.md](../ARCHITECTURE.md) — v3.0.0-alpha.28，四层架构 + V8 阶段对照
- [ADR](adr.md) — 架构决策记录
- [主 Spec](spec.md) — 系统级需求规格（delta 合并）

---

## 状态卡

[.state-card.md](.state-card.md) — 实时阶段追踪
