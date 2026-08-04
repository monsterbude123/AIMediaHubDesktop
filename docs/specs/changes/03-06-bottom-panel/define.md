---
layer: fact
---

# 03-06-bottom-panel — Define

> Status: ✅ Approved | Capabilities: 5 | Closure: ready

## Problem

底部面板现有实现为 module-context 动态 Tab（不同模块展示不同 Tab 集合），spec 要求改为固定 5-Tab（logs / terminal / output / problems / queue）并列 + 独立面板维护。同时缺失拖拽高度调节、TabBadge 计数、键盘快捷键、SSE 生命周期绑定等 spec 定义的核心交互。

## Scope

修改 `BottomPanel` 容器为固定 5-Tab 布局，添加 DragHandle 拖拽、TabBadge、高度本地持久化、键盘快捷键、响应式适配。日志/问题/队列三个子面板已基本实现，补齐 spec 中尚未覆盖的细节（SSE 按需连接、虚拟滚动自动滚动浮动按钮、过滤 chip 着色等）。终端/输出为占位。

## Capabilities（5）

| # | Capability | 交付标准 |
|---|-----------|---------|
| C1 | **固定 5-Tab 容器**（含 DragHandle + 折叠 + 高度持久化） | 拖拽 120-600px，snap 10px，Ctrl+J 切换折叠，高度 localStorage |
| C2 | **日志面板 SSE 实时流** | react-virtuoso ≥55FPS（10000条），5 态全覆盖，SSE按需建连/断连，4 变体重连横幅 |
| C3 | **问题面板**（消费诊断数据） | 三维过滤 + 批量清除 + ZIP 导出，问题计数 TabBadge |
| C4 | **任务队列摘要** | MiniTaskRow 展示活跃任务（≤5条）+ 类型分布 + 活跃计数 TabBadge |
| C5 | **终端/输出占位** | "即将上线"UI，预留 TabDataSource 接口 |

## Non-Goals

- Phase 1 不引入 xterm.js / 不实现 Shell 命令执行
- 不修改后端 SSE / REST API 端点（`GET /api/logs/stream` 等已就绪）
- 不修改 `LogEntry` / `LogSource` / `TabDataSource<T>` 现有类型定义
- 不新增 Store（复用 `panelStore` + `layoutStore` + `logFilterStore`）
- 不移除现有 module-context Tab 映射（`MODULE_BOTTOM_TABS` 保留至 Phase 2 动态注册）

## Closure

```
C1 → 5-Tab 容器含 DragHandle + 折叠 + 高度持久化 + Ctrl+J
C2 → SSE 按需建连/断连（Tab 可见性驱动）+ 4 变体重连横幅
C3 → 问题列表三维过滤 + 批量清除 + ZIP 导出 + TabBadge（计数）
C4 → 活跃任务摘要 + TabBadge（计数）
C5 → 两个占位组件
```
