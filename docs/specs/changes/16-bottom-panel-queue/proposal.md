# 16-bottom-panel-queue — 队列 Tab — Proposal (Phase 2)

> **路径**：`docs/specs/changes/16-bottom-panel-queue/proposal.md`
> **日期**: 2026-07-09 | **协调**: 11-bottom-panel-shared | **强依赖**: 05-task-queue
> **范围**: DELTA ONLY（仅前端，**不新增后端**）

## 1. Why

`BottomPanelContent.tsx` 中 `QueuePlaceholder` 是临时骨架。队列是用户**集中监控 AIGC 任务**的唯一位置。

## 2. What

替换 `QueuePlaceholder` 为 `BottomPanelQueueView`，**完全复用 05-task-queue**。本 change 仅做 UI + 批量/单任务操作 + 排序 + StatusBar 联动。

## 3. Capabilities（C1-C8，可验证）

| ID | 能力 | 验证 |
|----|------|------|
| C1 | 任务列表：emoji + 任务名 + 模型 + 时间 + 进度 | 组件测试 |
| C2 | SSE 实时进度（复用 05 端点） | E2E |
| C3 | 批量：暂停/取消全部 + 重试失败 + 清除已完成 | 组件测试 |
| C4 | 单任务：取消/重试/查看结果/查看日志 | 组件测试 |
| C5 | 排序：默认时间倒序，可切优先级 | 组件测试 |
| C6 | StatusBar 联动：点 "📋 任务 N" → 切 queue + 展开 | E2E |
| C7 | 空数据：✨ "队列为空" | 视觉测试 |
| C8 | 调 05 API + 5 状态机 | 集成测试 |

## 4. Non-Goals

- **NG-1**：不新增后端（**完全复用 05**）
- **NG-2**：不做调度/编辑/创建
- **NG-3**：不做依赖图

## 5. Impact

- **新增**：`BottomPanelQueueView.tsx` + 测试
- **修改**：`BottomPanelContent.tsx`（1 行）+ `StatusBar.tsx`（联动）
- **零后端** | 零 DB | 零协议

## 6. Out of Scope

其他 Bottom Tab（12/13/14/15）、任务详情（14）、AI Provider 监控（04）。

## 7. 依赖

| 依赖 | 状态 | 阻塞? |
|------|------|------|
| 10-app-shell | ✅ Accept | 否 |
| **05-task-queue** | 📐 Plan | **🛑** — 仅可停在 proposal/spec/contract。05 完成 → 联调 → 实施 |
| 11-bottom-panel-shared | Intake 完成 | 否 |

**顺序**：阶段 1 启 12/15 → 阶段 2 启 14+16（05 完成后）。

## 7. 风险

🟡 MEDIUM：05 时序未定。如 05 调整，回流 spec-writer 同步 contract。

---

## 8. Spec 路径映射

| Capability | Spec 路径 | 状态 |
|-----------|-----------|------|
| queue-view | [`specs/queue-view/spec.md`](specs/queue-view/spec.md) | draft |

| 原型 | 路径 | 状态 |
|------|------|------|
| 队列 Tab 增量 | [`prototypes/queue-view.md`](prototypes/queue-view.md) | draft |
| 容器主结构 | [`../10-app-shell/prototypes/bottom-panel.md`](../10-app-shell/prototypes/bottom-panel.md) 图 4 | ✅ 复用 |

---

**作者**: proposal-writer | **下一步**: 用户审批 → spec-writer → 2026-07-09 已完成 spec draft
**Spec 作者**: spec-writer | **Spec 状态**: draft（待用户审批）
