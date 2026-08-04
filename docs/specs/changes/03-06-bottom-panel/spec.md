---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
---

# 03-06-bottom-panel — 底部面板

> 纯产品规格，不包含技术实现细节。设计决策见 `design.md`。

---

## 1. 共享基础设施

### 1.1 底部可折叠多 Tab 面板容器

- **5-Tab 并列**：logs / terminal / output / problems / queue
- **高度可拖拽**：120px ~ 600px
- **集成位置**：00-02-app-shell 的 BottomPanel（C7 插槽）
- **状态管理**：`panelStore` 管理当前活跃 Tab

### 1.2 各面板独立维护

每个 Tab 内容作为独立模块开发，通过容器注册机制挂载。

---

## 2. 日志面板

### 2.1 SSE 实时日志流

- `useLogStream` hook：管理 SSE 连接、自动重连、缓冲区
- 日志按级别着色（error 红 / warn 黄 / info 蓝 / debug 灰）

### 2.2 LogFilterBar

| 组件        | 行为           |
| --------- | ------------ |
| source 按钮组 | 按日志来源过滤（后端/前端/插件）|
| 搜索过滤      | 文本搜索 + 正则模式切换 |

### 2.3 SseReconnectBanner

- SSE 断连时显示重连提示横幅
- 自动重连倒计时 + 手动重连按钮
- 重连成功后自动消失

### 2.4 视图状态

| 状态        | 触发条件      |
| --------- | --------- |
| loading   | 初始连接中     |
| streaming | SSE 流活跃   |
| idle      | 连接正常但无新日志 |
| error     | 连接失败/超时   |

---

## 3. 终端面板

- **Phase 1 占位**：不引入 xterm.js
- 展示占位 UI，提示"终端功能即将上线"
- 预留 Shell 命令执行接口（`executeCommand`），但不实现

---

## 4. 输出面板

- **Phase 1 占位**
- 展示占位 UI，提示"输出面板即将上线"
- 预留给任务执行输出 / AI 生成结果展示

---

## 5. 问题面板

### 5.1 诊断问题列表

- 消费 `00-03-diagnostic` 系统数据
- 问题卡片展示：level 图标、source、摘要、时间

### 5.2 过滤

| 过滤维度     | 选项                           |
| -------- | ---------------------------- |
| level    | error / warn / info / debug  |
| source   | 按诊断来源模块                      |
| resolved | 已解决 / 未解决 / 全部                |

### 5.3 单条操作

| 操作     | 行为         |
| ------ | ---------- |
| 查看详情   | 展开问题完整信息   |
| 标记已解决  | 更新 resolved 状态 |
| 删除     | 从列表中移除     |

### 5.4 批量操作

- 批量清除已解决问题
- ZIP 导出诊断包（收集所有问题 + 关联日志）

---

## 6. 不变量

| #   | 不变量            | 说明                  |
| --- | -------------- | ------------------- |
| 1   | Tab 切换不丢失滚动位置  | 切换 Tab 后返回，滚动位置恢复  |
| 2   | 面板高度在合法范围内     | 拖拽不超出 120-600px    |
| 3   | SSE 连接按需建立/关闭   | 仅在日志 Tab 活跃时建立连接   |
| 4   | 面板内容懒加载        | 非活跃 Tab 不渲染内容      |
| 5   | 问题面板数据与诊断系统同步  | 诊断系统新增问题实时反映到面板   |
| 6   | ZIP 导出完整性       | 导出包含所有选中问题及关联日志   |


---

## 7. ADDED Requirements（基于原型反推）

> **变更范围**: BottomPanel 容器 + 5 Tab + 日志 SSE 流 + 问题面板 UI + 队列视图 + 持久化 + 状态机
> **反推来源**: `prototypes/design-prompt.md` §1-§7 + `prototypes/ui-ux-logic.md` §1-§7 + `aigc-desktop-ui.design/pages/bottom-panel.html`
> **权威实现**: `src/support/panel-store.ts` + `src/features/bottom-panel/` + `src-tauri/src/api/logs.rs`

### Requirement: REQ-BOTPANEL-UI-01 — BottomPanel 容器与 5 Tab 切换

BottomPanel 容器渲染 5 Tab（日志 / 终端 / 输出 / 问题 / 任务队列），每次仅渲染当前活跃 Tab 的内容（条件渲染，非 display:none），其余 Tab DOM 不挂载。TabBar 顶部对齐，激活 Tab 显示 2px primary 下边框（`border-b-2 border-primary`）。

#### Scenario: 默认打开聚焦日志 Tab

- **GIVEN** 用户首次加载任意嵌入 BottomPanel 的页面
- **WHEN** BottomPanel 首次挂载
- **THEN** `activeBottomTab = 'logs'`（默认值）
- **AND** 日志 Tab 显示激活态（2px primary 下边框）
- **AND** ContentArea 渲染 LogsView
- **AND** 终端/输出/问题/队列 Tab 的 DOM 不挂载

#### Scenario: 切换 Tab 保持滚动位置

- **GIVEN** 用户在日志 Tab 滚到底部（scrollTop=1000）
- **WHEN** 用户点击问题 Tab → 再点击日志 Tab
- **THEN** 日志 Tab ContentArea scrollTop 恢复为 1000（INV-BOTPANEL-01）

#### Scenario: TabBadge 计数实时刷新

- **GIVEN** 诊断问题 Tab Badge 当前显示 `3`
- **WHEN** 诊断系统新增 1 条 error 级别问题
- **THEN** 问题 Tab Badge 在 < 100ms 内更新为 `4`
- **AND** Badge 样式保持 `bg-red-500/15 text-red-400`（error 变体）

#### Scenario: 队列 Tab Badge 显示活跃任务数

- **GIVEN** 任务队列有 2 条活跃任务
- **WHEN** BottomPanel 渲染 TabBar
- **THEN** 队列 Tab Badge 显示 `2`
- **AND** Badge 样式为 `bg-blue-500/15 text-blue-400`（info 变体）

### Requirement: REQ-BOTPANEL-RESIZE-01 — 高度可拖拽与边界约束

DragHandle 是 BottomPanel 顶部 3px 可拖拽区域（`h-[3px] cursor-ns-resize`），hover 时变绿（`bg-primary`），拖拽过程中面板高度实时跟随鼠标，释放时 snap 到最近 10px 整数。合法范围 [120px, 600px]。

#### Scenario: 拖拽到 320px 并持久化

- **GIVEN** 当前 BottomPanel 高度 = 144px（默认 h-36）
- **WHEN** 用户在 DragHandle 按下并向下拖拽 180px
- **THEN** 高度实时更新到 324px（鼠标位置）
- **AND** 释放时 snap 到 320px（10px 整数）
- **AND** 写入 `localStorage["bottom-panel-height"] = "320"`（INV-BOTPANEL-PERSIST-01）

#### Scenario: 拖拽下限截断 120px

- **GIVEN** 用户从 144px 高度向上拖拽
- **WHEN** 拖拽高度尝试设为 80px
- **THEN** 实际高度 clamp 到 120px（下限）
- **AND** 视觉反馈：鼠标仍可继续移动，但面板不再缩小

#### Scenario: 拖拽上限截断 600px

- **GIVEN** 当前高度 500px
- **WHEN** 用户向下拖拽尝试设为 700px
- **THEN** 实际高度 clamp 到 600px（上限）
- **AND** 拖拽中 StatusBar 显示「已达最大高度」Toast 提示

#### Scenario: localStorage 异常值 clamp

- **GIVEN** `localStorage["bottom-panel-height"] = "9999"`（外部篡改）
- **WHEN** BottomPanel 初始化读取高度
- **THEN** clamp 到 600px（上限）
- **AND** 重新写回 localStorage 为 `"600"`

### Requirement: REQ-BOTPANEL-PERSIST-01 — 折叠状态与 Tab 顺序持久化

面板折叠状态、激活 Tab、用户调整后的高度全部持久化到 localStorage，页面刷新后自动恢复。`panelStore` 使用 zustand persist 中间件，localStorage 不可用时降级内存。

#### Scenario: 折叠状态持久化

- **GIVEN** 用户折叠面板（`bottomPanelOpen=false`）
- **WHEN** 刷新页面（F5）
- **THEN** BottomPanel 保持折叠状态
- **AND** `localStorage["bottom-panel-open"] = "false"`

#### Scenario: 激活 Tab 持久化

- **GIVEN** 用户切换到「任务队列」Tab（`activeBottomTab='queue'`）
- **WHEN** 刷新页面
- **THEN** BottomPanel 默认展开 + activeTab 恢复为 `queue`
- **AND** QueueView 立即渲染（无需点击 Tab）

#### Scenario: localStorage 不可用降级内存

- **GIVEN** 用户浏览器禁用 localStorage（隐私模式）
- **WHEN** `panelStore` 初始化
- **THEN** persist 中间件捕获 QuotaExceededError
- **AND** store 正常工作（内存模式）
- **AND** 页面刷新后状态重置为默认值（不崩溃 — INV-STORE-02）

#### Scenario: 高度<150px 自动精简模式

- **GIVEN** BottomPanel 当前高度 = 144px
- **WHEN** TabBar 渲染
- **THEN** Tab 文字隐藏，仅显示图标 + Badge（icon-only 模式）
- **AND** FilterBar/ToolBar 折叠为 icon-only
- **AND** LogRow 仅显示时间 + 级别（隐藏 Source + Message）

### Requirement: REQ-BOTPANEL-SSE-01 — SSE 实时日志流与生命周期管理

`useLogStream` hook 管理 SSE 连接（`EventSource('/api/logs/stream')`），生命周期受 `activeBottomTab === 'logs' && bottomPanelOpen === true` 双条件控制。快速切换 Tab 时 200ms debounce 防竞态。

#### Scenario: 进入日志 Tab 建立 SSE

- **GIVEN** `activeBottomTab='logs'` 且 `bottomPanelOpen=true`
- **WHEN** BottomPanel 渲染 LogsView
- **THEN** `useEffect` 创建 `new EventSource('/api/logs/stream')`
- **AND** `sseStatus = 'connecting'`
- **AND** 后端推送日志时 `logs` 数组实时追加

#### Scenario: 离开日志 Tab 关闭 SSE

- **GIVEN** SSE 已建立（`sseStatus='connected'`）
- **WHEN** 用户切换到问题 Tab
- **THEN** `useEffect` cleanup 调用 `eventSource.close()`
- **AND** `sseStatus` 保留为 `'connected'`（不重置，便于返回时恢复）

#### Scenario: 快速切换 Tab 防竞态

- **GIVEN** 用户在 200ms 内依次切换 logs → problems → logs
- **WHEN** BottomPanel 处理切换事件
- **THEN** 200ms debounce 期间不建立/关闭 SSE
- **AND** debounce 结束后仅保留最后一次的状态（logs + open）
- **AND** 不产生"已 close 但又新建"的悬挂 EventSource（INV-BOTPANEL-CONCUR-01）

#### Scenario: 折叠面板立即关闭 SSE

- **GIVEN** 日志 Tab 活跃 + SSE 连接中
- **WHEN** 用户点击折叠按钮
- **THEN** `bottomPanelOpen=false` 触发 SSE close
- **AND** 折叠后 StatusBar 显示「🔴 离线」
- **AND** 展开后面板 + 日志 Tab 时 SSE 重建并补全错过的日志

### Requirement: REQ-BOTPANEL-SSE-02 — 重连状态机与 Backoff 策略

SSE 重连状态机覆盖 5 状态：`connecting / connected / disconnected / reconnecting / error`。Backoff 间隔 1s → 2s → 4s，超过 3 次失败进入 error 终态（仅手动重试）。

#### Scenario: 首次断开启动 backoff

- **GIVEN** SSE 处于 `connected` 状态
- **WHEN** EventSource 触发 `onerror`
- **THEN** 切换到 `disconnected`（黄色横幅「⚠️ SSE 连接断开，正在重连 (attempt 1/3)」）
- **AND** 启动 backoff 定时器，1s 后尝试重连

#### Scenario: 第二次失败 backoff 翻倍

- **GIVEN** SSE 已失败 1 次（attempt=1）
- **WHEN** 重连后立即再次失败
- **THEN** `disconnected` 横幅更新为 `attempt 2/3`
- **AND** backoff 间隔 = 2s（前一次的 2 倍）

#### Scenario: 第三次失败进入 error 终态

- **GIVEN** SSE 已失败 2 次（attempt=2）
- **WHEN** 重连后再次失败
- **THEN** 切换到 `error` 终态（红色横幅「❌ SSE 重连失败 (3/3)」）
- **AND** 停止自动重连（不再启动定时器）
- **AND** 横幅显示 3 按钮：「🔄 手动重试」「⏸ 停止重连」「✕ 隐藏」

#### Scenario: 重连成功补全日志

- **GIVEN** SSE 处于 `reconnecting` 状态（attempt=2）
- **WHEN** EventSource 触发 `onopen`
- **THEN** 切换到 `connected`
- **AND** 显示绿色横幅「✓ SSE 已重新连接（错过 N 条日志）」（2s 后自动消失）
- **AND** 调用 `GET /api/logs?since={lastTimestamp}` 批量补全错过的日志

#### Scenario: 手动停止重连（终态保留）

- **GIVEN** SSE 处于 `error` 终态
- **WHEN** 用户点击「⏸ 停止重连」按钮
- **THEN** EventSource.close() 被调用
- **AND** 横幅被移除
- **AND** `sseStatus` 保持 `error`（不重置）
- **AND** 不再有任何自动重连尝试

### Requirement: REQ-BOTPANEL-LOG-FILTER-01 — 日志过滤（级别/源/关键字）

LogFilterBar 提供 3 维过滤：级别单选、源多选、关键字搜索（200ms debounce）。过滤逻辑前端 AND 计算，case-insensitive。

#### Scenario: 级别单选过滤

- **GIVEN** 日志缓冲区有 100 条（INFO=60, WARN=30, ERROR=10）
- **WHEN** 用户选择「级别: ERROR」
- **THEN** `filterLevel='ERROR'`
- **AND** filteredLogs 长度 = 10
- **AND** 级别 chip 着色 `bg-red-500/10 border-red-500/30 text-red-400`

#### Scenario: 源多选过滤

- **GIVEN** 日志源含 Axum/Scanner/DB/Asset/Plugin/AIGC/HTTP/Diagnostic/SSE 9 类
- **WHEN** 用户在 SourceMultiSelect 勾选「Axum」+「Scanner」
- **THEN** `filterSources = Set(['Axum', 'Scanner'])`
- **AND** filteredLogs 仅保留 source 属于该集合的条目
- **AND** 显示 2 个 Badge chip + ✕ 移除按钮

#### Scenario: 关键字搜索 200ms debounce

- **GIVEN** 关键字输入框为空
- **WHEN** 用户输入 "timeout"（连续 5 次按键，间隔 50ms）
- **THEN** 前 4 次输入不触发过滤计算（debounce 期内）
- **AND** 第 250ms 时最后一次输入触发 filteredLogs 更新
- **AND** 匹配规则：`message.toLowerCase().includes('timeout')`（case-insensitive）

#### Scenario: 清除关键字按钮

- **GIVEN** 关键字输入框含 "error"
- **WHEN** 用户点击右侧 ✕ 按钮
- **THEN** `filterKeyword=''`
- **AND** filteredLogs 恢复显示所有级别 + 源匹配的条目
- **AND** 列表滚动位置保持当前

#### Scenario: 过滤后无匹配

- **GIVEN** 用户设置 `filterLevel='DEBUG'`，但缓冲区无 DEBUG 日志
- **WHEN** LogList 渲染
- **THEN** 列表区显示居中占位「(无匹配日志)」
- **AND** 工具栏计数显示「0 条 | 过滤后 0」
- **AND** 工具栏所有按钮 `disabled`（除「清空日志」外）

### Requirement: REQ-BOTPANEL-LOG-AUTO-SCROLL-01 — 自动滚动与浮动按钮

自动滚动开关默认开，新日志推送时 react-virtuoso 滚动到底部（`followOutput='smooth'`）。用户上滚 > 50px 时自动关闭，浮动按钮「↓ N 条新日志」出现。

#### Scenario: 默认自动滚动跟随

- **GIVEN** 自动滚动开关 = true（默认）
- **WHEN** 后端推送新日志
- **THEN** virtuoso `followOutput='smooth'` 触发
- **AND** 列表自动滚到底部，新日志可见

#### Scenario: 用户上滚关闭自动滚动

- **GIVEN** 自动滚动 = true，列表滚到底部
- **WHEN** 用户向上滚动 60px（> 50px 阈值）
- **THEN** `autoScroll = false`（通过 `atBottomStateChange` 回调）
- **AND** 工具栏图标从 🔄 变为 ⏸
- **AND** 浮动按钮「↓ 12 条新日志」出现在右下角

#### Scenario: 点击浮动按钮恢复自动滚动

- **GIVEN** 浮动按钮显示「↓ 5 条新日志」
- **WHEN** 用户点击该按钮
- **THEN** virtuoso 滚动到底部
- **AND** `autoScroll = true`
- **AND** 浮动按钮消失

### Requirement: REQ-BOTPANEL-LOG-EXPORT-01 — 清空/复制/导出操作

LogToolBar 提供 4 操作：清空日志（DELETE /api/logs）、复制选中（clipboard）、导出 JSON、导出 Text。所有操作在 SSE 离线态仍可执行（操作历史数据）。

#### Scenario: 清空日志二次确认

- **GIVEN** 日志缓冲区有 500 条
- **WHEN** 用户点击「🗑 清空日志」
- **THEN** 弹出 AlertDialog「确认清空全部日志？此操作不可撤销」
- **AND** 用户点击「确认」→ 调用 `DELETE /api/logs`
- **AND** 响应 2xx → logs 清空 + 显示「📋 暂无日志记录」空态

#### Scenario: 复制选中日志行

- **GIVEN** 用户单击某日志行（`selectedEntry` 不为 null）
- **WHEN** 用户点击「📋 复制选中 (1)」
- **THEN** 完整 JSON 写入剪贴板（`navigator.clipboard.writeText(JSON.stringify(entry))`）
- **AND** Toast 提示「已复制 1 条日志」
- **AND** 无选中时按钮 `disabled`

#### Scenario: 导出 JSON 下载

- **GIVEN** 日志缓冲区有 10000 条
- **WHEN** 用户点击「⬇ 导出 JSON」
- **THEN** 浏览器下载 `amh-logs-{YYYYMMDD-HHmmss}.json`
- **AND** 文件内容为 `LogEntry[]` JSON 数组
- **AND** Content-Type: application/json

#### Scenario: 导出 Text 下载

- **GIVEN** 同上
- **WHEN** 用户点击「⬇ 导出 Text」
- **THEN** 浏览器下载 `amh-logs-{YYYYMMDD-HHmmss}.txt`
- **AND** 每行格式：`HH:MM:SS [LEVEL] [SOURCE] message`

#### Scenario: SSE 离线时复制/导出仍可用

- **GIVEN** SSE 处于 `disconnected` 状态，历史日志保留
- **WHEN** 用户点击「复制选中」或「导出 JSON」
- **THEN** 操作正常执行（操作当前 logs[] 快照）
- **AND** 工具栏计数显示「10,000 条 | 离线」
- **AND** 仅「清空日志」保持可点击（操作历史）

### Requirement: REQ-BOTPANEL-PROBLEMS-01 — 问题面板列表与过滤

ProblemsTable 消费 `useDiagnosticIssues`（来自 00-03-diagnostic），按 level / source / resolved 三维过滤，单击展开详情。批量操作支持清除已解决 + ZIP 导出。

#### Scenario: 切换到问题 Tab 自动加载

- **GIVEN** `activeBottomTab='problems'`
- **WHEN** ProblemsView 首次渲染
- **THEN** `useDiagnosticIssues` 自动调用 `GET /api/diagnostics/issues`
- **AND** 表格按 `created_at DESC` 渲染
- **AND** 每行显示：level 图标 + source + description(truncate) + 时间

#### Scenario: 三维过滤组合

- **GIVEN** 系统有 6 条问题（2 error + 2 warning + 2 info, resolved=3/6）
- **WHEN** 用户选择 `level=error&source=api&resolved=未解决`
- **THEN** 表格仅显示 level=error + source=api + resolved=false 的问题
- **AND** 列表长度 = 0（假设无匹配）→ 显示「(无匹配问题)」占位

#### Scenario: 单击展开问题详情

- **GIVEN** 用户单击某问题行
- **WHEN** ProblemsTable 触发选中
- **THEN** 行样式变为 `bg-accent/20 + border-l-2 border-accent`
- **AND** 下方展开 ProblemDetail（完整描述 + 关联日志摘要 + 建议修复方案）

#### Scenario: 批量清除已解决

- **GIVEN** 系统有 5 条问题（3 resolved + 2 unresolved）
- **WHEN** 用户点击「清除已解决」按钮
- **THEN** 调用 `DELETE /api/diagnostics/issues?resolved=true`
- **AND** 响应 2xx → 表格移除 3 条已解决问题
- **AND** 表格仅剩 2 条 unresolved

#### Scenario: ZIP 导出诊断包

- **GIVEN** 用户点击「导出 ZIP」按钮
- **WHEN** ProblemsToolbar 触发导出
- **THEN** 调用 `GET /api/diagnostics/export`（沿用 00-03 契约）
- **AND** 浏览器下载 `amh-diagnostic-{YYYYMMDD-HHmmss}.zip`
- **AND** ZIP 含 `meta.json` + `incidents.json` + `system.log`

### Requirement: REQ-BOTPANEL-QUEUE-01 — 任务队列摘要视图

QueueView 展示活跃任务摘要（活跃计数 + 类型分布 chips + 最多 5 条 MiniTaskList），消费 `useTaskQueue` store（来自 03-05）。

#### Scenario: 空队列空态

- **GIVEN** 系统无活跃任务
- **WHEN** 用户切换到队列 Tab
- **THEN** QueueView 显示居中空态（clock icon + 「暂无活动任务」）
- **AND** TabBadge 不显示数字（或显示 `0`）

#### Scenario: 活跃任务列表渲染

- **GIVEN** 队列有 3 条活跃任务（类型：扫描=1, AIGC=2）
- **WHEN** QueueView 渲染
- **THEN** QueueSummary 显示「活跃: 3」+ 2 个类型 chip（扫描: 1 / AIGC: 2）
- **AND** MiniTaskList 渲染 3 行 MiniTaskRow（StatusDot + TaskType + TaskTitle）

#### Scenario: 任务状态变化实时刷新

- **GIVEN** 某任务状态从「排队」变为「运行中」
- **WHEN** 后端推送 SSE 事件 `task:status`
- **THEN** MiniTaskRow 的 StatusDot 颜色从 yellow 变为 green
- **AND** 工具栏无变化（队列为只读视图）

### Requirement: REQ-BOTPANEL-KEYBOARD-01 — 键盘快捷键

BottomPanel 提供 7 个键盘快捷键，覆盖折叠/展开、Tab 切换、列表导航。

#### Scenario: Ctrl+J 切换面板折叠

- **GIVEN** 面板处于展开态
- **WHEN** 用户按 `Ctrl+J`
- **THEN** `bottomPanelOpen` 切换为 `false`
- **AND** SSE 立即关闭（如日志 Tab 活跃）

#### Scenario: Ctrl+Shift+L 展开并切到日志

- **GIVEN** 面板处于折叠态，activeTab='problems'
- **WHEN** 用户按 `Ctrl+Shift+L`
- **THEN** `bottomPanelOpen=true` + `activeBottomTab='logs'`
- **AND** LogsView 立即渲染 + SSE 建立

#### Scenario: 日志列表上下箭头导航

- **GIVEN** LogList 处于聚焦态，`selectedEntry` 不为 null
- **WHEN** 用户按 `↓`
- **THEN** `selectedEntry` 更新为下一条日志（virtuoso scrollIntoView）
- **AND** 旧选中样式清除，新行应用 `bg-accent/20`

#### Scenario: Enter 复制选中行

- **GIVEN** 日志列表某行被选中
- **WHEN** 用户按 `Enter`
- **THEN** 完整 JSON 写入剪贴板（等同点击「复制选中」按钮）
- **AND** Toast「已复制 1 条日志」

### Requirement: REQ-BOTPANEL-ERR-01 — 错误边界与异常降级

BottomPanel 5 Tab 各自的 ErrorBoundary 独立隔离，单个 Tab 崩溃不影响其他 Tab。常见错误态（无日志/SSE 失败/5xx）提供明确恢复路径。

#### Scenario: 日志 Tab 崩溃隔离

- **GIVEN** LogsView 渲染时发生未捕获 React 错误
- **WHEN** ErrorBoundary catch 触发
- **THEN** LogsView 区域显示 fallback UI（⚠️ icon + 错误摘要 + 「🔄 重试」按钮）
- **AND** 其他 4 Tab（终端/输出/问题/队列）仍可正常切换
- **AND** SSE 连接自动关闭（避免悬挂）

#### Scenario: 后端 5xx 错误占位

- **GIVEN** `GET /api/logs` 返回 503
- **WHEN** LogsView 初始加载
- **THEN** 列表区显示错误占位（⚠️ + 「无法加载日志」+ 503 状态码）
- **AND** 提供 2 按钮：「🔄 重试」（重发请求 + 重建 SSE）+「📋 复制诊断」（调用 `buildFeedbackBundle`）
- **AND** 工具栏所有按钮 `disabled`

#### Scenario: ZIP 导出超时降级

- **GIVEN** `GET /api/diagnostics/export` 30 秒内未返回
- **WHEN** ProblemsToolbar 触发导出
- **THEN** 触发 fetch abort
- **AND** Toast「导出超时，请重试」（error 级别）
- **AND** 导出按钮恢复 enabled 状态

#### Scenario: ZIP 文件大于 100MB 提示

- **GIVEN** 导出请求返回 Content-Length=150MB
- **WHEN** ProblemsToolbar 接收响应头
- **THEN** Toast「文件较大，建议分批导出」（warning 级别）
- **AND** 下载仍然继续（仅警告，不阻断）

### Requirement: REQ-BOTPANEL-RESPONSIVE-01 — 4 断点响应式行为

BottomPanel 适配 4 断点：Desktop ≥1280px / Compact 1024-1279px / Narrow 800-1023px / Mobile <800px。日志行列按断点精简。

#### Scenario: Compact 断点 Tab 仅图标

- **GIVEN** 视口宽度 = 1100px（Compact 断点）
- **WHEN** TabBar 渲染
- **THEN** Tab 仅显示图标 + Badge，文字「日志/终端/输出/问题/任务队列」隐藏
- **AND** FilterBar 折叠为弹出菜单（点 ▼ 展开）

#### Scenario: Mobile 断点全屏 Sheet

- **GIVEN** 视口宽度 = 600px（Mobile 断点）
- **WHEN** BottomPanel 渲染
- **THEN** 面板从底部弹起为全屏 Sheet，占视口 60% 高度
- **AND** 日志行仅显示 `HH:MM [LEVEL] message`（不显示秒 + 源）
- **AND** 工具栏精简为「清空 + 计数」

#### Scenario: 窗口 resize 联动

- **GIVEN** 当前 panelHeight = 500px，视口 = 800px
- **WHEN** 视口缩小到 600px（resize 事件）
- **THEN** panelHeight 自动调整为 `viewport * 0.4 = 240px`（超过 50% 视口触发）
- **AND** localStorage 同步更新为 `"240"`

### Requirement: REQ-BOTPANEL-STATUSBAR-LINK-01 — StatusBar 联动

StatusBar 上的问题计数和任务计数可点击，触发 BottomPanel 展开 + 切到对应 Tab。

#### Scenario: 点击问题计数切到问题 Tab

- **GIVEN** StatusBar 显示「🔴 1 个问题」，面板处于折叠态
- **WHEN** 用户点击该计数
- **THEN** `bottomPanelOpen=true` + `activeBottomTab='problems'`
- **AND** ProblemsView 立即渲染

#### Scenario: 点击任务计数切到队列 Tab

- **GIVEN** StatusBar 显示「📋 任务 2」，面板处于折叠态
- **WHEN** 用户点击该计数
- **THEN** `bottomPanelOpen=true` + `activeBottomTab='queue'`
- **AND** QueueView 立即渲染

---

## 8. Invariants

| ID | 描述 | 范畴 |
|----|------|------|
| **INV-BOTPANEL-01** | Tab 切换不丢失滚动位置 — 切换 Tab 后返回，scrollTop 恢复 | FE |
| **INV-BOTPANEL-02** | 面板高度恒在 [120px, 600px] — 拖拽或 localStorage 异常值均 clamp | FE |
| **INV-BOTPANEL-03** | SSE 连接仅在 `activeBottomTab='logs' && bottomPanelOpen=true` 时建立，否则立即关闭 | FE |
| **INV-BOTPANEL-04** | 非活跃 Tab DOM 不挂载（条件渲染，非 display:none） | FE |
| **INV-BOTPANEL-05** | 问题面板数据与诊断系统实时同步 — `useDiagnosticIssues` 通过 SSE 推送增量更新 | FE |
| **INV-BOTPANEL-06** | ZIP 导出包含全部选中问题 + 关联日志（沿用 00-03 契约） | BE |
| **INV-BOTPANEL-07** | 日志环形缓冲上限 10000 条（FIFO 覆盖最旧） | FE |
| **INV-BOTPANEL-08** | SSE 自动重连最多 3 次，超过后必须手动重试 | FE |
| **INV-BOTPANEL-09** | 过滤逻辑前端 AND 计算（level AND source IN {...} AND message contains keyword），case-insensitive | FE |
| **INV-BOTPANEL-10** | 关键字输入 200ms debounce — 防抖期内不触发过滤计算 | FE |
| **INV-BOTPANEL-CONCUR-01** | 快速切换 Tab（< 200ms）不产生"已 close 但又新建"的悬挂 EventSource | FE |
| **INV-BOTPANEL-PERSIST-01** | 面板高度/折叠状态/Tab 顺序持久化到 localStorage，刷新后自动恢复 | FE |
| **INV-BOTPANEL-LOG-01** | 自动滚动关闭阈值 = 用户上滚 > 50px（atBottomStateChange 触发） | FE |
| **INV-BOTPANEL-ERR-01** | 单 Tab ErrorBoundary 隔离 — 单 Tab 崩溃不影响其他 4 Tab | FE |
