---
layer: fact
---

# 队列平台 — UI/UX 交互逻辑

> **视觉源**: [`aigc-desktop-ui.design/pages/queue-platform.html`](../../../../../aigc-desktop-ui.design/pages/queue-platform.html)（标题: 队列平台 — AIGC Media Hub）

## 引用的 HTML 文件

| 角色 | 文件 | `<title>` | 用途 |
|------|------|-----------|------|
| 主页面 | `queue-platform.html` | 队列平台 — AIGC Media Hub | 跨模块任务总览（task/model/asset/diagnostic），3 视图模式切换 |

## 组件树

```
QueuePlatformPage
├── TitleBar (全局)
├── ActivityBar
│   └── ActivityIcon[] ×6 (folder/cpu/list-checks[active]/settings/...)
├── QueueSidebar
│   ├── SidebarHeader ("任务队列" + chevron)
│   ├── SidebarTabs ("任务分类" | "筛选器")
│   ├── CategoryList
│   │   ├── CategoryItem[running] (loader icon + "进行中" + count badge#3B82F6)
│   │   ├── CategoryItem[pending] (clock icon + "排队中" + count badge)
│   │   ├── CategoryItem[completed] (check-circle + "已完成" + count badge)
│   │   ├── CategoryItem[failed] (x-circle + "失败" + count badge)
│   │   ├── CategoryItem[paused] (pause-circle + "已暂停" + count badge)
│   │   └── CategoryItem[all] (bar-chart-3 + "全部任务" + count badge)
│   └── StatsSection
│       ├── StatRow ("今日完成": 23)
│       ├── StatRow ("成功率": 98.4%)
│       ├── StatRow ("平均耗时": 12.3s)
│       └── MiniBarChart (7天, 绿色柱子)
├── TabBar
│   └── TabItem[] ("资产管理" | "模型管理" | "任务队列"[active])
├── QueueToolbar
│   ├── SearchInput (搜索任务... + ⌘K)
│   ├── TypeSegmentedControl (全部 | 普通任务 | AIGC任务[active, blue count badge])
│   ├── StatusFilterPills (全部[active] | 进行中 | 排队中 | 已完成 | 失败)
│   ├── BatchPauseButton ("批量暂停")
│   └── ClearCompletedButton ("清空已完成")
├── TaskList (react-virtuoso)
│   ├── StickySectionHeader[running] ("进行中" + count 3)
│   │   ├── TaskCard[running, AIGC] (缩略图 + 标题 + 类型badge + Provider + 进度条 + 取消/暂停)
│   │   ├── TaskCard[running, batch] (缩略图 + 标题 + 批量进度 + Provider + 进度条 + 取消/暂停)
│   │   └── TaskCard[running, model-download] (下载icon + 标题 + 速度/ETA + 进度条 + 取消)
│   ├── StickySectionHeader[pending] ("排队中" + count 5)
│   │   └── TaskCard[pending] ×5 (缩略图/clock + 标题 + 等待时间 + 序号badge #1~#5)
│   ├── StickySectionHeader[completed] ("已完成—今日" + count 12)
│   │   └── TaskCard[completed] ×4 (缩略图/check + 标题 + 耗时)
│   └── StickySectionHeader[failed] ("失败" + count 2)
│       └── TaskCard[failed] ×2 (缩略图/x-circle + 标题 + 错误描述 + 重试按钮)
├── RightPanel
│   ├── DetailHeader ("任务详情" + maximize/x)
│   ├── OutputPreview (图片预览区 / 占位 "等待生成完成")
│   ├── PropertyList (任务ID/状态/类型/Provider/模型)
│   ├── PromptSection ("提示词" → 原文)
│   ├── ParameterTags (尺寸/Steps/CFG/采样器 等 tag)
│   ├── TimeSection (开始时间/结束时间/总耗时)
│   ├── ProgressRing (SVG 环形进度图 60% + "Step 18/30")
│   └── TaskLogSection (日志搜索 + 6行日志条目)
└── StatusBar
    ├── GPUInfo ("GPU 78% · VRAM 2.3GB/8GB")
    └── ViewSwitcher (grouped | switcher | mixed)
```

## 交互流

### 流程 1：用户进入队列页面 → 选中任务 → 查看/操作详情

```
1. 用户点击 ActivityBar "list-checks" 图标
2. 路由切换到 /queue，SSE 连接建立 (GET /api/tasks/stream)
3. Sidebar 加载分类计数，TaskList 渲染分组任务卡片
4. 用户点击第一个任务卡片 → 卡片左侧出现绿色选中边框 + 浅绿背景
5. RightPanel 更新为选中任务的详情数据
6. 用户点击 RightPanel 内「取消」按钮
7. 前端乐观更新：卡片状态 → cancelling，按钮 disabled
8. POST /api/{module}/tasks/:id/cancel 发送
9. SSE 推送 cancelled 事件 → 卡片从"进行中"移到"已取消"或移除
10. 乐观更新成功，不 rollback
11. 若请求失败 → rollback，卡片恢复原状态，Toast "取消失败"
```

### 流程 2：批量操作 — 清空已完成任务

```
1. 用户点击 Toolbar「清空已完成」按钮
2. Confirm Dialog 弹出："确认清除 12 条已完成任务？此操作不可撤销"
3. 用户确认 → Dialog 关闭，按钮进入 loading
4. POST /api/{module}/tasks/clear?status=completed 发送
5. 成功后 SSE 推送 batch-update 事件
6. "已完成"分区的所有卡片 fade-out 动画 300ms 后移除
7. Sidebar 计数更新（已完成 127 → 0；全部 138 → 126）
8. 若请求失败 → Toast "清除失败: {reason}"，按钮恢复
```

### 流程 3：3 视图模式切换

```
1. 用户在 StatusBar 点击视图切换器 "switcher"
2. TaskList 重新组织：仅显示当前选中 module 的任务
3. Toolbar 上方出现 ModuleSwitcher（4 个 module tab：📋task/📦model/📁asset/🔍diagnostic）
4. 用户点击 "📦model" → 列表切换为 model 模块的任务
5. model 下载任务行显示额外列：速度 + ETA
6. 用户切换到 "mixed" → 列表混合显示所有模块任务
7. 每行左侧新增 ModuleTag 列，标识所属模块
8. 用户切换到 "grouped" → 恢复默认分组视图
9. 视图选择持久化到 localStorage（useTaskPlatformSortStore）
```

### 流程 4：SSE 断连与恢复

```
1. SSE 连接因网络波动断开
2. SseReconnectBanner 从顶部滑入（黄色背景，300ms transition）
3. 显示 "连接已断开 · 将在 5s 后重试" + 手动"重连"按钮
4. 倒计时每秒递减，到 0 自动尝试重连
5. 重连成功 → Banner 滑出消失，TaskList 数据刷新
6. 重连失败 → 倒计时重置为 5s，继续尝试
7. 连续 3 次失败 → Banner 变为红色 "无法连接服务"，停止自动重试，仅保留手动按钮
8. 用户手动点"重连"→ 重置重试计数，重新开始自动重试流程
```

## 状态管理

| Store | 状态字段 | 类型 | 说明 |
|-------|---------|------|------|
| `useQueueStore` | `tasks` | `Map<string, GenericTask>` | 所有模块的任务集合，key 为 taskId |
| `useQueueStore` | `selectedTaskId` | `string \| null` | 当前选中任务 ID，驱动 RightPanel |
| `useQueueStore` | `taskSnapshots` | `Map<string, GenericTask>` | 乐观更新前快照，用于 rollback |
| `useQueueStore` | `batchOpState` | `'idle' \| 'loading' \| 'error'` | 批量操作状态 |
| `useTaskPlatformSortStore` | `viewMode` | `'grouped' \| 'switcher' \| 'mixed'` | 视图模式，持久化 localStorage |
| `useTaskPlatformSortStore` | `activeModule` | `TaskKind \| null` | switcher 模式下的当前 module |
| `useTaskPlatformSortStore` | `statusFilter` | `TaskStatus \| 'all'` | 状态过滤 |
| `useTaskPlatformSortStore` | `typeFilter` | `'all' \| 'normal' \| 'aigc'` | 类型过滤 |
| `useQueueStore` | `sseStatus` | `'connecting' \| 'connected' \| 'disconnected' \| 'error'` | SSE 连接状态 |

## 组件行为规格

### TaskCard 行为矩阵

| 状态 | 缩略图 | 进度条 | 操作按钮 | 右侧内容 |
|------|--------|--------|---------|---------|
| running (AIGC) | ✅ 渐变色占位 | ✅ 绿色 | 暂停 + 取消 | 进度% + Step信息 |
| running (model download) | ❌ download图标 | ✅ 蓝色 | 暂停 + 取消 | 已下载/总量 + ETA |
| running (asset) | ❌ file图标 | ✅ 绿色 | 取消 | 进度% + 文件数 |
| running (diagnostic) | ❌ activity图标 | ❌ indeterminate | 取消 | "收集中..." |
| pending | ✅/❌ (同running) | ❌ | - | 序号badge #1~#5 + 等待时间 |
| completed | ✅/❌ (同running) | ❌ | 日志 | 绿色对勾 + 耗时 |
| failed | ✅(半透明)/❌ x-circle | ❌ | 重试 | 红色错误描述 |
| paused | 同 running | 暂停态进度 | 恢复 + 取消 | ⏸️ 已暂停 |
| cancelling | 同 running | ❌ spinner | (disabled) | "取消中..." |

### StickySectionHeader 行为

- 展开/折叠：点击箭头切换，折叠后该分区所有卡片隐藏，计数 badge 保留
- 粘性定位：滚动到分区时固定到 Toolbar 下方（top: 40px）
- 下一个分区 header 推走上一个（CSS sticky 自然行为）
- 折叠状态持久化到 sessionStorage（会话级，不跨 Tab）

### RightPanel 行为

- 未选中任务时：显示空态（"选择一个任务查看详情"）
- 选中后：从 `useQueueStore.selectedTaskId` 派生数据
- 预览区：AIGC 任务显示生成结果图，其他任务显示类型图标
- 任务日志：最多展示最近 20 条，支持关键字过滤（前端过滤）
- SSE 实时更新：进度环、属性行、日志行随 SSE 事件实时刷新

## 错误与边界处理

### 1. 乐观更新回滚
- 操作前：`taskSnapshots.set(taskId, cloneDeep(task))`
- 操作失败：`tasks.set(taskId, taskSnapshots.get(taskId))` + `taskSnapshots.delete(taskId)`
- 回滚后 Toast 提示用户操作失败原因，卡片恢复交互

### 2. 大量任务性能保障
- ≥ 50 条任务自动启用虚拟滚动（react-virtuoso）
- Sticky header 使用 CSS `position: sticky`，无 JS 计算
- 进度条动画使用 CSS transform/transition，避免 JS 动画开销
- SSE 事件批量合并：100ms 内的多个 progress 事件合并为一次更新

### 3. 并发操作冲突
- 用户在批量清空期间点击单个删除 → 单删除加入队列，批量完成后执行
- 用户在取消任务时该任务恰被 SSE 推送为 completed → SSE 数据优先，覆盖乐观更新
- 两个用户（极端情况）同时操作同一任务 → 后端返回 409 Conflict，前端展示最新数据

### 4. 任务日志溢出
- RightPanel 任务日志区最大高度 200px，超出 scroll
- 超过 1000 条日志 → 仅展示最近 200 条 + "加载更多" 按钮
- 日志行超长 → truncate + tooltip 显示全文

### 5. 视图切换数据保留
- 从 grouped → switcher → grouped：折叠状态、滚动位置均保留
- 从 mixed → switcher：当前已应用过滤保留
- 视图切换不影响已选中的任务（RightPanel 保持）
