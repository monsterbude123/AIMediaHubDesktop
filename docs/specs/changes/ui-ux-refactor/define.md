# UI/UX 重构 — 统一 Define

> 范围: 7 模块全栈 UI/UX 重构
> 输入: `docs/specs/*/prototypes/` (14 files) + `docs/specs/contracts/` (7 files) + `aigc-desktop-ui.design/` (26 HTML pages)

## Why

当前核心布局组件（DesktopShell/TitleBar/ActivityBar/Sidebar）绕过 Props 直接读 Zustand Store，导致组件不可测试、不可复用、与 Store 实现强绑定。CSS 令牌体系不完整（缺 `--aigc-accent`/`--aigc-hover`/`--aigc-active` 等），Store 层存在字段名偏差与缺失（layoutStore 4 字段需重命名、panelStore 缺 7 字段、recentItemsStore 缺失）。`docs/specs/contracts/` 已定义目标接口与令牌体系，重构即对齐。

## Capabilities

1. **显式 Props 化** — 核心布局组件接受显式 Props 而非直读 Store（契约: `component-props.md`）
2. **CSS 令牌对齐** — 补齐 `--aigc-*` 令牌体系，保留已有 `--color-*` 体系（契约: `design-tokens.md`）
3. **Store 层重构** — layoutStore/panelStore/recentItemsStore 按契约修正（契约: `store-contracts.md`）
4. **组件独立化** — TreeView/FilterPanel/QuickActionCard/RecentItemsList 从模块中抽离为 reusable
5. **原型保真** — 26 个 HTML Design 页面 → React 组件，覆盖 7 模块 × 5 态 = 35 格交互矩阵

## Non-Goals

- 不修改后端 Axum 路由或 SQLite schema
- 不新增模块功能（纯重构，0 新 feature）
- 不改变路由架构（React Router v7 layout route 不变）
- 不碰 `docs/contracts/schema.sql` 或 `manifest-schema.json`
- 不重构 plugin 系统内核

## Design

**策略**: 渐进式，自底向上。先基础设施 → 外壳 → 内容。原地重构，不搬迁文件。

```
Phase A 基础层: CSS tokens → layoutStore → panelStore → recentItemsStore
Phase B 外壳层: DesktopShell → TitleBar → ActivityBar → Sidebar → Welcome → StatusBar
Phase C 内容层: 00-03-diagnostic → 03-asset → 04-model → 05-queue → 03-06-bottom-panel
```

## Tasks

| 模块 | P | 组件 |
|------|---|------|
| 00-01-foundation | P0 | CSS tokens 补齐 + 4 独立组件提取 (TreeView/FilterPanel/QuickActionCard/RecentItemsList) |
| 00-02-app-shell | P0 | DesktopShell/TitleBar/ActivityBar/Sidebar/Welcome/StatusBar/ResizeHandle/DraggableTab |
| 00-03-diagnostic | P1 | HealthGrid/MetricCard/ToolButton/DiagnosticPanel |
| 03-asset | P1 | Gallery/AssetCard/AssetDetail + TreeView+FilterPanel 集成 |
| 04-model | P2 | ModelGrid/ModelCard/ModelDetail/ImportDropZone |
| 05-queue | P2 | TaskList/TaskCard/QueuePanel/SseReconnectBanner |
| 03-06-bottom-panel | P2 | BottomPanel/LogList/BottomTab/DragHandle |

## Closure

1. 所有 Store 字段/签名/Actions 与 `store-contracts.md` 一致
2. 核心布局组件 Props 与 `component-props.md` 一致（含 Callbacks）
3. `--aigc-*` 令牌完整定义于 `src/index.css`，与 `design-tokens.md` 对齐
4. 7 模块 × 5 态 = 35 格交互矩阵全部可验证（`interaction-states.md`）
5. `npm run build` 零错误 + `npm run lint` 零警告
6. 26 HTML Design 页面均有对应 React 组件，视觉偏差 ≤ 容忍阈值
