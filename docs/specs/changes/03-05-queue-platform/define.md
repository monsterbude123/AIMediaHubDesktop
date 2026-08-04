---
layer: fact
---

# 03-05-queue-platform — Define

> 来源: spec.md + design.md + prototypes/ui-ux-logic.md + contracts/（store/component/domain/api/event/interaction）

## Context
通用队列平台页，统一展示 4 模块（task/model/asset/diagnostic）任务。用户从 ActivityBar 进入，左侧 Sidebar 状态分类，中央 TaskList 3 种视图模式，右侧面板详情。SSE 实时推送 32 事件 + 聚合流。

## Capabilities (5)

| # | Capability | Scope |
|---|-----------|-------|
| C1 | **QueuePlatformPage** — 主页面框架 | TabBar 集成 + 路由 /queue + SSE 连接生命周期（切页面关闭） |
| C2 | **QueueSidebar** — 侧栏分类+统计 | CategoryItem ×6（运行中/排队中/已完成/失败/已暂停/全部）+ StatsSection（今日完成/成功率/平均耗时）+ 7天 MiniBarChart |
| C3 | **TaskCard ×4 变体** — 状态驱动卡片 | running（进度条+暂停/取消）、pending（序号badge+等待时间）、completed（绿色对勾+耗时）、failed（红色错误描述+重试按钮） |
| C4 | **TaskList + ModuleViewSwitcher** — 列表与视图 | react-virtuoso 虚拟滚动(≥50条) + StickySectionHeader（粘性+折叠）+ 3视图切换（grouped/switcher/mixed）+ ModuleTag 列 |
| C5 | **RightPanel + ProgressRing** — 任务详情 | 预览图 + 属性列表 + Prompt原文 + 参数Tags + 时间线 + SVG环形进度 + 任务日志(20条+过滤) |

## Non-Goals
- 任务拖拽排序（future，不在本期）
- 后端 API 实现（复用现有 /api/task-platform + queueStore）
- 响应式 Mobile/Tablet 断点完整实现（仅 Desktop ≥1280px 完整三栏；Compact 折叠 RightPanel）
- 诊断模块 SSE 事件扩展（复用现有 useQueueSse）

## Dependencies
- **已有基础设施**: `queueStore`（数据+乐观更新+rollback）✅, `taskPlatformSortStore`（viewMode/排序/过滤/persist v2）✅, `useQueueSse` ✅, `useQueueActions` ✅
- **跨模块契约**: `design-tokens.md`（暗色主题 CSS 变量）, `component-props.md`（纯展示+Props注入）, `interaction-states.md`（5态+错误态）, `domain-models.md`（GenericTask/4Payload）
- **共享组件复用**: `SseReconnectBanner`（底部面板 logs/ 已有 ✅）

## Architecture Notes
- 组件 Props 注入模式：纯展示组件，数据由 QueuePlatformPage 从 Store 取出注入
- SSE 单连接 `/api/tasks/stream`，前端按 module 过滤分发
- 乐观更新：操作前 snapshot → 失败 rollback → Toast 提示
- 排序/视图持久化：localStorage via taskPlatformSortStore persist
- 折叠状态：sessionStorage（会话级，不跨 Tab）
- 进度条动画 CSS transform/transition，无 JS 动画

## Risks
| 风险 | 缓解 |
|------|------|
| react-virtuoso 与 sticky header 冲突 | Prototype 已验证 CSS sticky 兼容；备选 @tanstack/virtual |
| SSE 事件高频(100+条/秒) → 渲染卡顿 | 100ms 批量合并（prototypes §2.3 已规划） |
| 4 种 Payload 差异化渲染复杂度 | TaskCard 变体通过 discriminated union exhaustiveness check 覆盖 |

## Closure
- 验收标准见 `checklist.md`
- 测试要求: 组件渲染测试 + Store 契约测试 + SSE mock 集成测试 + TaskCard 4 变体 snapshot
- 不变量: 9 条（spec.md §7）全部需验证
- 接入标准: 每个模块文档 5 段必含（spec.md §6.1）
