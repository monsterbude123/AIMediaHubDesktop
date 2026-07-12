# Proposal: 15-bottom-panel-problems

> **Change**: 15-bottom-panel-problems | **协调**: 11-bottom-panel-shared | **状态**: proposal 草案
> **日期**: 2026-07-09 | **优先级**: P1 | **复杂度**: 🟢 低

---

## Why

BottomPanel 已就位（10-app-shell ✅ Accept），5 个 Tab 全是占位组件。问题 Tab 是 5 Tab 中**复用度最高**的 — 07-diagnostic-feedback 已归档，API / 数据模型 / 测试全部就绪。纯前端实现，**零后端变更**，是 5 Tab 中最快出成果的（P1）。

## What

新增 `BottomPanelProblemsView` 替换 `ProblemsPlaceholder`，渲染 07 的问题列表。与 StatusBar 联动：点击「🔴 N 个问题」自动展开 + 切换到 problems Tab。级别过滤偏好通过 Zustand persist 持久化（key=`amh.problems.filter`）。

## Capabilities

| # | 能力 | 验证方式 |
|---|------|---------|
| C1 | 问题列表渲染（级别 emoji + 描述 + 来源 + 时间，倒序） | 组件测试 |
| C2 | 级别过滤（⚠️ Warning / 🔴 Error / ℹ️ Info + 偏好持久化） | 组件 + 持久化测试 |
| C3 | 批量操作（清除已解决 / 复制选中 / 导出诊断包，复用 07 API） | 组件 + API 集成 |
| C4 | StatusBar 联动（点击计数 → 展开 + 切到 problems） | E2E |
| C5 | 空数据状态（✅ "未检测到问题"） | 视觉测试 |
| C6 | 调用 07 API（GET/DELETE/EXPORT，mock 后端） | 集成测试 |

## Non-Goals

- ❌ 不新增后端代码（完全复用 07）
- ❌ 不做实时通知 / SSE 订阅（07 处理）
- ❌ 不做问题优先级排序（默认时间倒序）
- ❌ 不做问题编辑 / 状态修改（仅清除）
- ❌ 不做问题搜索（v2 再议）
- ❌ 不复用 12 的虚拟滚动（问题量级 < 1000）

## Impact

- **后端**: 0 变更
- **新增**: `ProblemsView.tsx` + `ProblemsFilter.tsx` + `useProblemsData.ts` + `problemsFilterStore` slice
- **修改**: `BottomPanelContent.tsx`（1 行替换）+ `StatusBar.tsx`（联动逻辑）
- **测试**: 6 组件 + 1 集成 + 1 E2E
- **风险**: 🟢 LOW（纯前端 + 复用成熟后端）

## Out of Scope

后端 API 扩展、跨模块推送、移动端专属交互、国际化（v2 接入 i18n）。

---

> **下一步**: spec-writer 撰写 spec.md（BDD ≥ 3 + Invariants ≥ 2 + E2E ≥ 3 + 复用原型图 5）
