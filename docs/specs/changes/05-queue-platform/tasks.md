# 05-queue-platform — Tasks

> 来源: define.md Capabilities ×5 | 依赖: queueStore ✅, taskPlatformSortStore ✅, useQueueSse ✅

---

## C1: QueuePlatformPage — 主页面框架

- [ ] **T1.1** Route `/queue` 注册 + QueuePlatformPage lazy import 到 moduleRegistry（复用 TasksModule 入口）
- [ ] **T1.2** QueuePlatformPage 骨架：三栏布局（Sidebar w-64 / TaskList flex-1 / RightPanel w-96）+ SSE 连接生命周期（mount 连接 / unmount 关闭，invariant §5）
- [ ] **T1.3** TabBar 集成：QueuePlatformPage 嵌入 Tab + 使用现有 `SseReconnectBanner`（共享组件，不从零重建）
- [ ] **T1.4** QueuePlatformPage Props: 从 `useQueueStore` + `useTaskPlatformSortStore` 取数，注入子组件

---

## C2: QueueSidebar — 侧栏分类+统计

- [ ] **T2.1** `QueueSidebar` 组件: SidebarHeader("任务队列") + 标准 w-64, bg-sidebar
- [ ] **T2.2** `CategoryItem` 组件 ×6: running/pending/completed/failed/paused/all，各含图标 + 计数badge + 颜色（🔵🟡🟢🔴⏸️📊）+ onClick 设置 statusFilter
- [ ] **T2.3** `StatsSection` 组件: "今日完成" / "成功率" / "平均耗时" 三行统计（从 queueStore.tasks 派生）
- [ ] **T2.4** `MiniBarChart` 组件: 7 天迷你柱状图（绿色柱子 #22C55E），纯 CSS 实现
- [ ] **T2.5** QueueSidebar Props 注入 & 选中态联动：当前 active category → `useTaskPlatformSortStore.statusFilter`

---

## C3: TaskCard ×4 变体 — 状态驱动卡片

- [ ] **T3.1** `TaskCard` 容器组件: discriminated union（TaskKind）→ 渲染对应变体 + 通用框架（左侧 2px 选中边框、hover 浅背景、行高 56-64px）
- [ ] **T3.2** `TaskCard[running]`: 缩略图 + 标题 + 进度条（AIGC绿/普通蓝 h=6px） + 暂停/取消按钮 + 进度% + Step 信息
- [ ] **T3.3** `TaskCard[pending]`: 缩略图/clock图标 + 标题 + 序号badge(#1~#5) + 等待时间
- [ ] **T3.4** `TaskCard[completed]`: 缩略图/check图标 + 标题 + 绿色对勾 + 耗时
- [ ] **T3.5** `TaskCard[failed]`: 缩略图(半透明)/x-circle图标 + 标题 + 红色错误描述(truncate) + 重试按钮
- [ ] **T3.6** `TaskCard[paused/cancelling]`: paused → ⏸️暂停态进度 + 恢复/取消；cancelling → spinner + "取消中..." + disabled 按钮
- [ ] **T3.7** model-download 特殊列: TaskCard 内条件渲染 speed + ETA 列（仅 TaskKind='model'）
- [ ] **T3.8** diagnostic 特殊列: TaskCard 内条件渲染 Level + Source 列（仅 TaskKind='diagnostic'）

---

## C4: TaskList + ModuleViewSwitcher — 列表与视图

- [ ] **T4.1** `TaskList` 组件: react-virtuoso 挂载，≥50 条启用虚拟滚动，分组渲染（按 status → sections）
- [ ] **T4.2** `StickySectionHeader` 组件: 粘性定位 `position: sticky; top: 40px` + 展开/折叠箭头 + 计数badge + 状态色背景
- [ ] **T4.3** 折叠状态: sessionStorage 持久化（会话级），点击箭头 toggle，折叠后子卡片隐藏
- [ ] **T4.4** `ModuleViewSwitcher` 组件: 3 按钮 grouped/switcher/mixed，StatusBar 位置，onClick → `setViewMode`
- [ ] **T4.5** switcher 视图: ModuleSwitcher 子组件（4 module tab: 📋task/📦model/📁asset/🔍diagnostic），Toolbar 上方出现
- [ ] **T4.6** mixed 视图: 统一列表 + 每行左侧 `ModuleTag`（📋蓝/📦紫/📁绿/🔍橙 pill）+ module tag 列
- [ ] **T4.7** grouped 视图: 按 module/status 分组（由 `groupBy` 控制），默认 module → 每个 module 内按 status 分组
- [ ] **T4.8** `QueueToolbar` 集成: SearchInput + 状态过滤 Pills + 批量暂停 + 清空已完成（复用现有 `QueueToolbar` 组件）
- [ ] **T4.9** 5 态覆盖: Loading（Skeleton 骨架屏 4-6 行）、Empty（Clock 图标 + "暂无活动任务"）、Default（虚拟滚动）、Error（"服务暂时不可用" + 重试按钮）、Boundary（标题 truncate、不足一屏无虚拟滚动）

---

## C5: RightPanel + ProgressRing — 任务详情

- [ ] **T5.1** `RightPanel` 容器: w-96, bg-card, 未选中→空态（"选择一个任务查看详情"），选中→从 selectedTaskId 派生数据
- [ ] **T5.2** `OutputPreview` 区域: AIGC 任务显示生成结果图，其他显示类型图标占位
- [ ] **T5.3** `PropertyList` 区域: 6 属性行（任务ID/状态/类型/Provider/模型），从 GenericTask 字段映射
- [ ] **T5.4** `PromptSection`: Prompt 原文展示（AIGC 任务特有），其他任务隐藏
- [ ] **T5.5** `ParameterTags`: 尺寸/Steps/CFG/采样器 tag pills（AIGC 任务特有）
- [ ] **T5.6** `TimeSection`: 开始时间/结束时间/总耗时（completed 任务显示）
- [ ] **T5.7** `ProgressRing` 组件: SVG 环形进度（stroke-dashoffset 动画 500ms ease-out）+ 中心数字（60%）+ "Step 18/30"
- [ ] **T5.8** `TaskLogSection`: 任务日志区 max-h=200px scroll，最多展示 20 条，前端关键字过滤，超长 truncate + tooltip
- [ ] **T5.9** SSE 实时更新: 进度环、属性行、日志行随 SSE 事件实时刷新（useEffect subscribe）

---

## 批量操作 & 乐观更新

- [ ] **T6.1** 批量暂停全部: POST `/api/{module}/tasks/pause` → 乐观更新所有 running→paused
- [ ] **T6.2** 批量取消全部: 乐观更新所有 pending/running→cancelling → SSE 推送后 confirmed
- [ ] **T6.3** 重试失败项: POST `/api/{module}/tasks/:id/retry` 逐条发送 → failed→pending
- [ ] **T6.4** 清空已完成: Confirm Dialog("确认清除 N 条已完成任务？此操作不可撤销") → POST clear → 卡片 fade-out 300ms
- [ ] **T6.5** 单任务操作: 取消/暂停/重试 → 乐观更新 snapshot→rollback 流程 + Toast 反馈

---

## 测试

- [ ] **T7.1** 组件渲染测试: QueuePlatformPage, QueueSidebar, CategoryItem, TaskCard ×4 变体, TaskList, StickySectionHeader, RightPanel, ProgressRing — 每个 ≥1 test
- [ ] **T7.2** Store 契约测试: `queueStore.test.ts` 现有测试通过 ✅；确认 `taskPlatformSortStore.test.ts` 通过 ✅
- [ ] **T7.3** SSE mock 集成测试: useQueueSse → CustomEvent dispatch → queueStore.upsertTask 调用链
- [ ] **T7.4** 乐观更新回滚测试: cancel/retry/pause 失败 → rollback + Toast
- [ ] **T7.5** 5 态快照测试: Loading/Empty/Default/Error/Boundary snapshot
- [ ] **T7.6** 3 视图模式测试: grouped → switcher → mixed 切换 + 数据保留验证
- [ ] **T7.7** 不变量验证测试: 9 条不变量（spec.md §7）
