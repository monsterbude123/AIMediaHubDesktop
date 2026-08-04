---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
---

# 00-04-system-settings — Spec

> **状态**: 🟢 review
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-029](docs/adr.md#adr-029) + [ADR-030](docs/adr.md#adr-030)
> **Capabilities**: 5（KV CRUD / useAppConfigStore 持久化 / SystemSettingsPage / agent LLM schema / 跨标签页同步）

## Requirements

### Requirement: REQ-1 — system_settings 表 KV CRUD 端点

提供运行时 KV 配置的 REST 接口，底层读写 `system_settings` 表（migration 012 已建）。

| 端点 | 方法 | 行为 |
|------|------|------|
| `/api/v1/config/{key}` | GET | 返回单条 `{key, value}`，无 key 返回 404 `{error: "not_found"}` |
| `/api/v1/config/{key}` | PUT | upsert，body `{value: "..."}`（value 必须是合法 JSON 字符串） |
| `/api/v1/config/{key}` | DELETE | 删除单条，幂等 |
| `/api/v1/config/bulk` | POST | body `{items: [{key, value}]}`，全部成功或全部回滚（事务） |

#### Scenario: PUT 单条配置 + GET 回读一致

- **Given** `system_settings` 表为空
- **When** `PUT /api/v1/config/ui.theme` body `{"value": "\"dark\""}`
- **Then** 返回 200，`GET /api/v1/config/ui.theme` 返回 `{"key": "ui.theme", "value": "\"dark\""}`

#### Scenario: GET 不存在的 key 返回 404

- **Given** `system_settings` 表无 `no.such.key`
- **When** `GET /api/v1/config/no.such.key`
- **Then** 返回 404 `{"error": "not_found"}`

#### Scenario: PUT 非法 JSON value 返回 400

- **Given** 任意状态
- **When** `PUT /api/v1/config/bad.key` body `{"value": "{invalid json}"}`
- **Then** 返回 400 `{"error": "invalid_json", "detail": "..."}`

#### Scenario: bulk 写入原子性（事务）

- **Given** 空表
- **When** `POST /api/v1/config/bulk` body `{"items": [{"key":"a","value":"\"1\""}, {"key":"b","value":"\"2\""}, {"key":"c","value":"\"3\""}]}`
- **Then** 返回 200，3 条全部写入；若任一 value 非法则全部回滚，0 条写入

---

### Requirement: REQ-2 — agent LLM 默认项 schema

`system_settings` 至少支持以下键，agent 启动/重连时读取：

| Key | 类型 | 约束 |
|-----|------|------|
| `agent.default_model` | string | 可选值由 `ai_service_configs.refresh_models` 返回的 model 列表限定 |
| `agent.default_provider` | int (外键) | 对应 `ai_service_configs.id` |
| `agent.system_prompt_suffix` | string | 空字符串 = 不注入；非空时追加到 agent system_prompt 末尾 |

#### Scenario: agent 重连后读取新默认值

- **Given** `agent.default_model` = `"gpt-4o"`，agent 已连接
- **When** `PUT /api/v1/config/agent.default_model` body `{"value": "\"claude-sonnet-4\""}`
- **Then** agent 下次重连（或 reconnect 信号）后，system_prompt 使用 `claude-sonnet-4`，无需重启 Python sidecar

#### Scenario: system_prompt_suffix 注入

- **Given** `agent.system_prompt_suffix` = `"\n优先使用中文回答"`
- **When** agent 启动/重连
- **Then** agent 的 system_prompt 末尾（所有系统指令之后）包含 `优先使用中文回答`

---

### Requirement: REQ-3 — SystemSettingsPage 入口 + 分组渲染

- ActivityBar 添加 ⚙️ 设置图标，点击打开 Settings 模块
- 页面布局：左侧 CategoryNav（按 contribution 分组）+ 右侧 SettingsGroup（每组渲染对应表单控件）
- 兼容 `ModuleConfigContribution` 协议（不改协议本身，仅消费其输出）

#### Scenario: ActivityBar 设置入口 + 页面渲染

- **Given** ModuleRegistry 已注册 SettingsModule（`moduleId="settings"`）
- **When** 用户点击 ActivityBar ⚙️ 图标
- **Then** WorkbenchArea 打开 SystemSettingsPage，左侧显示 CategoryNav（至少含"通用"/"Agent"/"显示"），右侧渲染对应 SettingsGroup

#### Scenario: contribution 分组渲染

- **Given** ModuleConfigContribution 注册了 `ui.theme`（分组"显示"）和 `agent.default_model`（分组"Agent"）
- **When** SystemSettingsPage 渲染
- **Then** CategoryNav 显示"Agent"和"显示"两个分组；选中"Agent"时右侧仅展示 agent 相关项

---

### Requirement: REQ-4 — useAppConfigStore 持久化下沉 + 跨标签页同步

将 Zustand `useAppConfigStore` 的持久化目标从 `localStorage` 改为 `/api/v1/config` 后端：

- `get(key)` — 读取设置时优先返回缓存，缓存失效时向后端刷新
- `set(key, value)` — 写入后端，成功后使相关读取失效，下次读取返回最新值
- 跨标签页同步：4 边界处理（正常 / null / 非法 JSON / key 不匹配）

#### Scenario: 设置变更后 reload 不丢

- **Given** 用户通过 Settings UI 将 `ui.theme` 改为 `"light"`
- **When** 页面 reload（F5）
- **Then** `useAppConfigStore` 初始化时从 `/api/v1/config/ui.theme` 读取到 `"light"`，UI 展示亮色主题

#### Scenario: 跨标签页同步

- **Given** 标签页 A 和 B 均打开 Settings 页面
- **When** 标签页 A 修改 `agent.default_model` 为 `"gpt-4o"`
- **Then** 标签页 B 的 `useAppConfigStore` 在 500ms 内反映新值 `"gpt-4o"`（通过 `storage` event → react-query refetch）

#### Scenario: localStorage 残留数据不污染

- **Given** `localStorage` 中存在旧版 `app-config` key（迁移前残留）
- **When** `useAppConfigStore` 初始化
- **Then** 忽略 localStorage 旧数据，仅从 `/api/v1/config/*` 后端读取（若后端无数据则用 store 默认值）

---

## ADDED Requirements（prototype 反推）

> **来源**: `prototypes/design-prompt.md` + `prototypes/ui-ux-logic.md` + `aigc-desktop-ui.design/pages/settings.html` 反向拆解。
> **目的**: 补充原型设计中已显现但原 §1–§4 Requirements 未覆盖的状态机、错误边界、持久化语义、并发约束、API 行为、配置默认值。
> **REQ ID 规则**: `REQ-SETTINGS-{CATEGORY}-{NN}` 类别枚举：`UI` / `STORE` / `BE` / `STATE` / `ERR` / `CFG` / `SH` / `SOURCE`。

---

### Requirement: REQ-SETTINGS-UI-01 — Settings 页面五区域布局

`SystemSettingsPage` 由 5 个固定区域组成，渲染顺序自上而下：TitleBar（`h-11 bg-card border-b`）+ ActivityBar（`w-12 bg-card border-r`）+ CategoryNav（`w-56 bg-sidebar border-r`）+ SettingsContent（`flex-1 overflow-y-auto bg-background`）+ StatusBar（`h-7 bg-card border-t`）。

#### Scenario: 桌面断点下五区域完整渲染

- **Given** Tauri 窗口宽度 ≥ 1024px 且 `ModuleRegistry` 已注册 `moduleId="settings"`
- **When** 用户点击 ActivityBar ⚙️ 图标
- **Then** `WorkbenchArea` 渲染 `SystemSettingsPage`，从左到右可见 ActivityBar（48px）+ CategoryNav（224px）+ SettingsContent（弹性填充），顶部 TitleBar（44px）+ 底部 StatusBar（28px），区域之间分别由 `border-r` / `border-b` / `border-t` 分隔

#### Scenario: SettingsContent 与 CategoryNav 通过 border-r 分隔

- **Given** Settings 页面处于 default 状态（"通用" 分类 active）
- **When** 视觉检查 CategoryNav 与 SettingsContent 边界
- **Then** 二者之间存在 `border-r border-border`（色值 `#1E2430`），Section 之间存在 `border-b border-border`，设置项之间无分隔线（`py-2.5` 间距区分）

---

### Requirement: REQ-SETTINGS-UI-02 — CategoryNav 12 分类 + 搜索过滤

`CategoryNav` 固定渲染 12 个分类（`general` / `appearance` / `storage` / `ai-services` / `task-queue` / `plugins` / `models` / `notifications` / `shortcuts` / `security` / `diagnostics` / `about`），每个分类有 `key` + `icon`（Lucide）+ `label`。搜索框输入触发客户端过滤，匹配规则为 `category.label.includes(query) || category.key.includes(query)`（不区分大小写）。

#### Scenario: 默认态展示 12 个分类

- **Given** Settings 页面初始加载完成，`useAppConfigStore` 全部 key 已加载
- **When** 视觉扫描 CategoryNav
- **Then** 从上至下依次显示 12 个分类项，每项含 `w-[15px] h-[15px]` 图标 + 文字 label，"通用" 处于 active（`bg-sidebar-accent` + 左侧 `w-0.5 bg-primary` 竖条）

#### Scenario: 搜索 "agent" 仅匹配 AI 服务分类

- **Given** CategoryNav 处于 default 状态（12 项显示）
- **When** 在 CategorySearch 输入框输入 "agent"
- **Then** 列表过滤后仅剩 "AI 服务"（icon=`bot`）一项，搜索框右侧出现 clear 按钮

#### Scenario: 搜索无结果显示空态

- **Given** CategoryNav 处于 default 状态
- **When** 在 CategorySearch 输入 "noresult"
- **Then** 列表清空，居中显示 `search` 图标 + `text-xs text-muted-foreground` 文本 "未找到匹配的设置项"

---

### Requirement: REQ-SETTINGS-UI-03 — SettingsControl 6 种控件类型 + 视觉规范

每个 `SettingsItem` 绑定一种控件类型，按 `controlType` 分发渲染：`toggle`（`w-9 h-5 rounded-full` + `w-4 h-4` dot）/ `dropdown`（`h-7 px-2.5 rounded-md text-xs bg-input border border-border` + `chevron-down`）/ `segmented`（`flex rounded-md overflow-hidden border border-border`，active=`bg-primary text-primary-foreground`）/ `stepper`（`[-] input [+]` 三段，`font-mono text-xs`）/ `text`（`h-7 rounded-md px-2 text-xs bg-input border border-border font-mono`，可叠加 `unit` 或 `browse` 后缀）/ `button`（`px-3 h-7 rounded-md text-xs border border-border bg-transparent`）。

#### Scenario: Toggle 控件 ON/OFF 视觉切换

- **Given** 配置项 `agent.failover` 值为 `true`
- **When** 渲染 Toggle 控件
- **Then** 容器背景 `bg-primary`（`#22C55E`），白色 dot `absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-white`；当值变为 `false` 时容器变 `bg-muted`，dot 移动至 `left-0.5`

#### Scenario: Stepper 控件边界值不溢出

- **Given** 配置项 `task_queue.concurrency` 定义 `min=1` / `max=10` / `step=1`
- **When** 用户在当前值=10 时点击 `[+]` 按钮，或在当前值=1 时点击 `[-]` 按钮
- **Then** 对应按钮 `disabled` 且 `cursor-not-allowed`，数值不变，不触发 PUT 请求

---

### Requirement: REQ-SETTINGS-STORE-01 — useAppConfigStore 状态与 Actions

`useAppConfigStore`（Zustand）的 state：`configMap: Record<string, string>` + `isLoading: boolean` + `errorMap: Record<string, string>` + `lastSyncTs: number`。Actions：`initConfig()`（批量 GET 初始化）/ `getConfig(key)` / `setConfig(key, value)`（PUT + invalidate）/ `deleteConfig(key)`（DELETE 幂等）/ `bulkSet(items)`（POST bulk）/ `onStorageEvent(event)`（跨标签页处理）。**Persist 中间件**: NONE；**Middleware**: react-query integration（swr 策略，`staleTime=30s`、`cacheTime=5min`、`retry=1`）。

#### Scenario: setConfig 调用 PUT 并触发 query invalidate

- **Given** `useAppConfigStore` 已初始化，`useConfig("ui.theme")` 缓存当前为 `"dark"`
- **When** 调用 `setConfig("ui.theme", "light")`
- **Then** 依次执行：`PUT /api/v1/config/ui.theme` body `{"value": "\"light\""}` → 返回 200 → `queryClient.invalidateQueries(["config", "ui.theme"])` → 触发 refetch → store `configMap["ui.theme"]` 更新为 `"light"`，`lastSyncTs` 更新

#### Scenario: react-query useConfig 缓存命中

- **Given** `useConfig("ui.theme")` 已在 30s 内成功 fetch 一次
- **When** 组件再次调用 `useConfig("ui.theme")`
- **Then** 返回缓存数据，不发出新的 GET 请求，`isLoading=false`

---

### Requirement: REQ-SETTINGS-STORE-02 — 持久化下沉 + localStorage 残留静默忽略

`useAppConfigStore` 的持久化目标从 `localStorage` 改为 `/api/v1/config` 后端。初始化时检测 localStorage 中旧版 `app-config` key → 仅记录存在事实但**不读取任何值**、**不删除该 key**（避免影响其他模块的合法 localStorage 使用），仅从 `/api/v1/config/*` 后端读取；后端无数据时使用 `ModuleConfigContribution` 中定义的 `defaultValue`。

#### Scenario: localStorage 残留 app-config 不污染 store

- **Given** `localStorage` 中存在 key `"app-config"` 值为 `{"ui.theme":"light"}`（迁移前残留）
- **When** `useAppConfigStore` 初始化
- **Then** 控制台不输出任何读取/警告日志；store 中 `ui.theme` 取值为后端 `GET /api/v1/config/ui.theme` 的返回值（无则用 store 默认值 `"dark"`）；localStorage 中 `"app-config"` 原值保留未删除

#### Scenario: 后端无数据时使用 ModuleConfigContribution 默认值

- **Given** `ModuleConfigContribution` 中 `agent.failover` 的 `defaultValue="false"`
- **And** 后端 `GET /api/v1/config/agent.failover` 返回 404
- **When** `useConfig("agent.failover")` 首次返回
- **Then** 返回 `"false"`（默认值），`isLoading=false`，UI 渲染 Toggle OFF 态

---

### Requirement: REQ-SETTINGS-STATE-01 — SettingsItem 控件状态机

每个 `SettingsItem` 控件存在 7 个状态：`loading` / `loaded` / `saving` / `save-success` / `save-error` / `syncing` / `disabled`。状态转移由 API 请求生命周期与 storage event 触发。

#### Scenario: loaded → saving → save-success 转换

- **Given** Toggle 控件处于 `loaded` 状态，值为 `false`
- **When** 用户点击 Toggle 触发 `setConfig("agent.failover", true)`（PUT 请求进行中）
- **Then** Toggle 立即切换至 `saving` 状态（dot 透明度 `opacity-70`、不可点击、乐观更新为 `true`）；PUT 返回 200 后转移至 `save-success`（恢复常态，`save-success` 等同 `loaded`）

#### Scenario: save-error 时控件回弹到旧值

- **Given** Toggle 当前 store 缓存旧值为 `false`
- **When** `setConfig("agent.failover", true)` 的 PUT 请求返回 5xx（网络错误）
- **Then** Toggle 转移至 `save-error` 状态：值回弹至 `false`、短暂红框闪烁 300ms、StatusBar 显示红字 "保存失败: 网络错误"，2s 后恢复 `loaded` 状态

#### Scenario: syncing 状态触发黄色边框闪烁

- **Given** Toggle 处于 `loaded` 状态，值为 `false`
- **When** 跨标签页 `storage` event 携带 `{"key":"agent.failover","value":"true"}` 到达
- **Then** Toggle 转移至 `syncing` 状态（`border-[#F59E0B]` 黄色边框 300ms）、refetch 后值更新为 `true`、StatusBar 显示 "已在其他标签页更新" 2s

---

### Requirement: REQ-SETTINGS-STATE-02 — 页面级状态：initializing / ready / offline

`SystemSettingsPage` 页面级状态由全局 `connectionStatus` + `useAppConfigStore.isLoading` + `errorMap` 推导：`initializing`（页面 mount，API 请求中）/ `ready`（全部 API 返回）/ `partial-ready`（部分 200 + 部分 404）/ `offline`（fetch rejected）。

#### Scenario: offline 时全页降级 + disabled

- **Given** `connectionStatus === 'offline'`（fetch rejected）
- **When** 用户进入 Settings 页面或离线发生在页面打开后
- **Then** SettingsContent 顶部渲染错误横幅 `bg-[rgba(239,68,68,0.1)] border border-[#EF4444] rounded-md px-4 py-3`，文本 "无法连接到配置服务"，右侧 "重试" 按钮；StatusBar 显示 red-dot + "离线"；所有控件 `opacity-50 pointer-events-none`

#### Scenario: partial-ready 使用 ModuleConfigContribution 默认值

- **Given** `initConfig()` 批量请求中：3 个 key 返回 200，2 个 key 返回 404
- **When** 请求完成
- **Then** 页面状态为 `partial-ready`：200 的 key 显示实际值，404 的 key 使用 `ModuleConfigContribution.defaultValue`；StatusBar 仍为 green-dot + "设置已自动保存"；用户可正常交互

---

### Requirement: REQ-SETTINGS-ERR-01 — PUT 失败错误边界

PUT `/api/v1/config/{key}` 失败分两类：(1) 400 `invalid_json` → 控件值回弹 + TextInput 红框 + 下方 `text-[11px] text-[#EF4444]` 错误提示（Toggle/Dropdown 由系统生成 JSON，400 出现时为异常）；(2) 5xx 或网络错误 → 控件回弹 + StatusBar 红字 "保存失败: {msg}"，2s 后恢复常态。

#### Scenario: TextInput 400 红框提示

- **Given** 配置项 `storage.model_dir` 当前值为 `"D:\\Models"`
- **When** 用户输入非法字符触发 PUT 返回 400 `{"error":"invalid_json","detail":"unexpected token"}`
- **Then** TextInput 边框变为 `border-[#EF4444]`；下方出现 `text-[11px] text-[#EF4444]` "值格式无效: unexpected token"；输入框 focus 自动选中文本；值回弹至 `"D:\\Models"`

#### Scenario: 5xx 网络错误红字 StatusBar

- **Given** Dropdown 当前显示 "ComfyUI"
- **When** `PUT /api/v1/config/agent.default_provider` 返回 502
- **Then** Dropdown 回弹至原值；StatusBar 显示 `text-[#EF4444]` "保存失败: 网络错误"，持续 2s 后恢复 "设置已自动保存"

---

### Requirement: REQ-SETTINGS-ERR-02 — 跨标签页 storage event 4 边界处理

`useAppConfigStore.onStorageEvent(event)` 必须按以下 4 边界分类处理：(a) `event.newValue === null`（localStorage.removeItem 触发）→ 忽略；(b) `newValue` 非合法 JSON → `try/catch JSON.parse` 静默忽略，不打日志；(c) 解析后 `parsed.key` 不在 `ModuleConfigContribution` 注册表中 → 忽略；(d) 正常 → `queryClient.invalidateQueries(["config", key])` + refetch + UI 更新 + StatusBar "已在其他标签页更新"。

#### Scenario: 正常同步触发 refetch

- **Given** 标签页 A 和 B 均打开 Settings
- **When** 标签页 A 调用 `setConfig("agent.default_model", "gpt-4o")` 成功后写入 `localStorage.setItem("config-sync-signal", JSON.stringify({key:"agent.default_model", value:"\"gpt-4o\"", ts:1721000000000}))`
- **Then** 标签页 B 在 500ms 内 `storage` event 触发 → 解析合法 JSON → key 匹配 → `invalidateQueries` + refetch → Dropdown 值更新为 "gpt-4o" → 黄色边框闪烁 300ms

#### Scenario: null newValue 静默忽略

- **Given** 标签页 B 已打开 Settings
- **When** 同源其他脚本调用 `localStorage.removeItem("config-sync-signal")` 触发 `storage` event，`event.newValue === null`
- **Then** `useAppConfigStore.onStorageEvent` 立即 return，不调用 invalidateQueries，无 UI 变化，无控制台日志

#### Scenario: 非法 JSON 静默忽略

- **Given** 标签页 B 已打开 Settings
- **When** `storage` event `event.newValue === "\"{broken json\""`
- **Then** `JSON.parse` 抛出异常被捕获，函数 return，无 UI 变化，无 `console.error` 输出

#### Scenario: key 不匹配静默忽略

- **Given** 标签页 B 已打开 Settings，`ModuleConfigContribution` 未注册 `"other-app.foo"`
- **When** `storage` event `event.newValue === '{"key":"other-app.foo","value":"\"bar\""}'`
- **Then** 解析成功但 `key` 不在注册表中，函数 return，无 UI 变化，无控制台日志

---

### Requirement: REQ-SETTINGS-ERR-03 — bulk 事务回滚错误

`POST /api/v1/config/bulk` 后端检测到任一 `value` 非法 JSON → 事务回滚，0 条写入，返回 400。前端处理：显示错误横幅 "批量保存失败: {detail}"，所有受影响的控件保持原值，用户可逐条修正后重试。

#### Scenario: bulk 部分非法触发全部回滚

- **Given** `system_settings` 表为空
- **When** `POST /api/v1/config/bulk` body `{"items":[{"key":"a","value":"\"1\""},{"key":"b","value":"{invalid}"},{"key":"c","value":"\"3\""}]}`
- **Then** 返回 400 `{"error":"invalid_json","detail":"items[1].value: ..."}`；数据库 0 条写入；前端展示错误横幅 "批量保存失败: items[1].value: ..."，不修改任何 store 缓存

---

### Requirement: REQ-SETTINGS-BE-01 — bulk 端点事务原子性 + 200/400 响应

`POST /api/v1/config/bulk` 接收 `{"items": [{key, value}]}`，在单个 SQLite/PostgreSQL 事务中执行全部 upsert；任一 `value` 非合法 JSON → 事务回滚，返回 400；全部成功 → 返回 200 且 `items` 中每条均可在随后 `GET /api/v1/config/{key}` 中读到。

#### Scenario: bulk 全合法写入 3 条

- **Given** `system_settings` 表为空
- **When** `POST /api/v1/config/bulk` body `{"items":[{"key":"a","value":"\"1\""},{"key":"b","value":"\"2\""},{"key":"c","value":"\"3\""}]}`
- **Then** 返回 200，事务提交；随后 `GET /api/v1/config/a` / `b` / `c` 均返回对应 `{key, value}`

#### Scenario: bulk 空 items 数组返回 400

- **Given** 任意状态
- **When** `POST /api/v1/config/bulk` body `{"items":[]}`
- **Then** 返回 400 `{"error":"empty_items","detail":"items must be non-empty array"}`

---

### Requirement: REQ-SETTINGS-BE-02 — DELETE 端点幂等性

`DELETE /api/v1/config/{key}` 在 key 不存在时仍返回 200，不抛 404（幂等语义），便于前端调用方无需先 GET 判断存在性。

#### Scenario: DELETE 不存在的 key 仍返回 200

- **Given** `system_settings` 表无 `no.such.key`
- **When** `DELETE /api/v1/config/no.such.key`
- **Then** 返回 200，响应体 `{"deleted": false}` 或空对象，数据库无变化

#### Scenario: DELETE 存在的 key 返回 200 且 key 消失

- **Given** `system_settings` 表存在 `ui.theme = "\"dark\""`
- **When** `DELETE /api/v1/config/ui.theme`
- **Then** 返回 200 `{"deleted": true}`；随后 `GET /api/v1/config/ui.theme` 返回 404 `{"error":"not_found"}`

---

### Requirement: REQ-SETTINGS-CFG-01 — 12 分类注册表与默认配置键

`ModuleConfigContribution` 注册 12 个分类（general/appearance/storage/ai-services/task-queue/plugins/models/notifications/shortcuts/security/diagnostics/about），每个分类包含若干 `SettingsItemDef`。以下键为原型已显式列举的配置键，必须在 `system_settings` 表中支持：

| Category | Key | controlType | 默认值 | 约束 |
|----------|-----|-------------|-------|------|
| general | `app.auto_update` | toggle | `true` | — |
| general | `app.language` | dropdown | `"zh-CN"` | 选项: `zh-CN` / `en-US` |
| general | `ui.theme` | segmented | `"dark"` | 选项: `dark` / `light` / `system` |
| general | `app.auto_start` | toggle | `false` | — |
| general | `window.default_size` | dropdown | `"1280x800"` | 选项: `1280x800` / `1440x900` / `1920x1080` |
| general | `window.remember_position` | toggle | `true` | — |
| general | `window.minimize_to_tray` | toggle | `true` | — |
| ai-services | `agent.default_provider` | dropdown | `"comfyui"` | 选项由 `ai_service_configs.refresh_providers` 返回 |
| ai-services | `agent.api_timeout` | stepper | `30` | min=5, max=120, step=5, unit="秒" |
| ai-services | `agent.concurrency` | stepper | `3` | min=1, max=10, step=1 |
| ai-services | `agent.failover` | toggle | `true` | — |
| storage | `storage.model_dir` | text+browse | `"D:\\Models"` | Windows 路径 |
| storage | `storage.asset_dir` | text+browse | `"D:\\素材库"` | Windows 路径 |
| storage | `storage.scan_interval` | dropdown | `"5min"` | 选项: `1min` / `5min` / `15min` / `1hour` / `disabled` |
| storage | `storage.disk_warning_threshold` | stepper | `90` | min=50, max=99, step=1, unit="%" |
| task-queue | `task_queue.max_parallel` | stepper | `3` | min=1, max=20, step=1 |
| task-queue | `task_queue.auto_retry` | toggle | `true` | — |
| task-queue | `task_queue.notify_on_complete` | toggle | `true` | — |
| task-queue | `task_queue.cleanup_after` | dropdown | `"7d"` | 选项: `1d` / `7d` / `30d` / `never` |
| diagnostics | `diagnostics.log_level` | dropdown | `"INFO"` | 选项: `DEBUG` / `INFO` / `WARN` / `ERROR` |
| diagnostics | `diagnostics.log_max_size` | stepper | `10` | min=1, max=100, step=1, unit="MB" |
| diagnostics | `diagnostics.perf_monitor` | toggle | `false` | — |

#### Scenario: 启动时初始化所有 key 默认值

- **Given** 后端 `system_settings` 表为空
- **When** `useAppConfigStore.initConfig()` 并行请求上述 22 个 key 全部返回 404
- **Then** store 缓存每个 key 为上表 `默认值` 列对应 JSON 字符串（如 `app.auto_update` → `"true"`，`storage.model_dir` → `"\"D:\\\\Models\""`），UI 渲染各控件对应默认态

#### Scenario: Dropdown 选项动态加载（agent.default_provider）

- **Given** `agent.default_provider` 已配置为 `"comfyui"`
- **When** 渲染该 Dropdown 控件时
- **Then** 触发 `GET /api/v1/ai-services/providers` 获取当前可用 provider 列表作为 options；若返回为空数组，Dropdown 展开显示 `text-xs text-muted-foreground px-3 py-2` "暂无可用选项"

#### Scenario: Stepper 边界值不触发 PUT

- **Given** `task_queue.max_parallel` 当前值为 `20`（已达 `max`）
- **When** 用户点击 `[+]` 按钮
- **Then** 按钮 `disabled` 且 `cursor-not-allowed`，不触发 PUT，`configMap["task_queue.max_parallel"]` 不变

---

### Requirement: REQ-SETTINGS-CFG-02 — 重置默认 + 导出配置

Settings 页面 footer 提供两个全局操作：(1) "重置默认" 按钮 → 调用 `POST /api/v1/config/bulk` 用上表默认值覆盖所有 key；(2) "导出配置" 按钮 → 生成 JSON 文件下载，内容为当前 store 中所有 `configMap` 序列化结果。

#### Scenario: 重置默认恢复出厂值

- **Given** 用户已将 `ui.theme` 改为 `"light"`、`agent.concurrency` 改为 `8`
- **When** 用户点击 footer "重置默认" 按钮并确认
- **Then** 触发 `POST /api/v1/config/bulk` body 含上表全部 22 条默认值；事务提交后 `invalidateQueries` 所有 key；UI 恢复默认值（`ui.theme="dark"`、`agent.concurrency=3`）

#### Scenario: 导出配置生成 JSON 文件

- **Given** 当前 store `configMap` 含 22 条键值对
- **When** 用户点击 footer "导出配置" 按钮
- **Then** 浏览器触发下载 `aigc-settings-{YYYYMMDD-HHmmss}.json`，文件内容为 `JSON.stringify(Object.fromEntries(configMap), null, 2)`

---

### Requirement: REQ-SETTINGS-SH-01 — 键盘快捷键

`SystemSettingsPage` 支持以下键盘快捷键：

| 快捷键 | 作用域 | 行为 |
|--------|--------|------|
| `↑` / `↓` | CategoryNav focus | 在分类列表中上下导航，高亮项切换 |
| `Enter` | CategoryNav focus | 选中当前高亮分类，触发 SettingsContent 重渲染 |
| `Esc` | CategorySearch focus | 清空搜索框内容 |
| `Ctrl+S` / `⌘S` | SettingsContent focus | `preventDefault` + 不触发浏览器保存对话框（自动保存已生效） |

#### Scenario: ↑↓ 键盘导航分类

- **Given** CategoryNav 当前 active 分类为 "通用"（索引 0）
- **When** 用户按 `↓` 键 2 次
- **Then** active 分类切换至 "AI 服务"（索引 3），左侧 primary 竖条跟随移动；SettingsContent 重渲染展示 AI 服务 section

#### Scenario: Esc 清空搜索框

- **Given** CategorySearch 输入框有 focus 且内容为 "agent"
- **When** 用户按 `Esc` 键
- **Then** 搜索框内容清空，分类列表恢复显示全部 12 项，"通用" 保持 active

#### Scenario: Ctrl+S 不弹出浏览器保存对话框

- **Given** SettingsContent 任意控件获得 focus
- **When** 用户按 `Ctrl+S`（macOS `⌘S`）
- **Then** `event.preventDefault()` 阻止浏览器默认保存行为，不弹出保存对话框，无任何副作用

---

### Requirement: REQ-SETTINGS-SOURCE-01 — 视觉证据目录 + 重渲染传播 < 100ms

所有 Settings 相关视觉证据（截图）落盘到 `docs/verifications/settings/` 目录；配置变更（PUT）成功后，react-query invalidate + refetch + 控件 UI 重渲染 总传播延迟 < 100ms（P95）。

#### Scenario: PUT 成功后 100ms 内 UI 反映

- **Given** Toggle 当前显示 `false`
- **When** `PUT /api/v1/config/agent.failover` body `{"value":"true"}` 在 t=0 返回 200
- **Then** 在 t=100ms 内 Toggle dot 位置已完成切换（`right-0.5`）、容器背景变 `bg-primary`、StatusBar 文本恢复 "设置已自动保存"

#### Scenario: 视觉证据 PNG 落盘到 docs/verifications/settings/

- **Given** Settings 页面已实现且验收阶段需提供截图
- **When** 通过 Chrome headless `--screenshot` 抓取 default / hover / active / empty-search / error-backend 五态
- **Then** 输出 PNG 文件位于 `docs/verifications/settings/{YYYY-MM-DD}-{state}.png`，文件满足 PNG magic（前 8 字节 `b'\x89PNG\r\n\x1a\n'`）+ 大小 ≥ 5000 bytes + 修改时间在最近 7 天内

---

## Invariants

- **INV-SET-01**: 任何 PUT 请求 `value` 必须是合法 JSON 字符串，否则返回 400
- **INV-SET-02**: agent LLM 默认项修改后，agent 重连时自动生效（无需重启 Python sidecar），且不直接读取 `ai_service_keys` 表（与 Key 池解耦）
- **INV-SET-03**: `POST /api/v1/config/bulk` 必须是原子事务——全部成功或全部回滚，不允许部分写入
- **INV-SET-04**: `system_settings` 表的主键是 `key`（TEXT UNIQUE），不允许重复 key，PUT 自动 upsert

---

## Acceptance

1. **CRUD 端点首轮通过**: `GET/PUT/DELETE /api/v1/config/{key}` 和 `POST /api/v1/config/bulk` 全部 4 个端点在 curl 验证中返回正确 HTTP 状态码和 JSON body（404 / 400 / 200 全覆盖）
2. **reload 不丢**: 通过 Settings UI 修改任意配置项 → 硬刷新（F5）→ 值保持不变（来源为 system_settings 表，非 localStorage）
3. **跨标签页同步 ≤ 500ms**: 两个浏览器标签页同时打开 Settings → 标签页 A 修改 → 标签页 B 在 500ms 内 UI 自动更新为新值
4. **agent 重连生效**: 修改 `agent.default_model` → agent 执行 reconnect（无需重启 Python sidecar）→ agent 使用新 model 名发起 LLM 请求

---

## Closure Checklist

> 来源: define.md §Closure

| # | 产出物 | 类型 | 状态 |
|---|--------|------|------|
| 1 | `backend/src/modules/settings/routes.rs` | 源码 | ✅ |
| 2 | `backend/src/modules/settings/services.rs` | 源码 | ✅ |
| 3 | `backend/src/modules/settings/types.rs` | 源码 | ✅ |
| 4 | `frontend/src/pages/SystemSettingsPage.tsx` | 源码 | ✅ |
| 5 | `frontend/src/stores/useAppConfigStore.ts`（修改） | 源码 | ✅ |
| 6 | 4 REST endpoint 契约验证 | 测试 | ✅ |
| 7 | system_settings 表（migration 012，已存在） | DB | ✅ |
| 8 | 验收通过：设置变更 live 生效 + reload 不丢 + 跨标签页同步 | 验收 | ✅ |

---

## E2E Checklist

- [x] **Playwright: 单页 CRUD 闭环** — 打开 Settings → 修改 `agent.default_model` → 确认 UI 展示新值 → F5 reload → 确认值不变
- [x] **Playwright: 跨标签页同步** — 两个 tab 打开 Settings → tab A 修改 `ui.theme` → tab B 的 UI 在 500ms 内自动更新
- [x] **Playwright: bulk 写入 + 事务回滚** — `POST /api/v1/config/bulk` 含 3 条合法配置 → 验证 3 条全部可 GET；再发一条含非法 JSON 的 bulk → 验证 0 条写入，原有 3 条不受影响
- [x] **Playwright: agent 重连生效** — 修改 `agent.default_model` → 触发 agent reconnect（或 disconnect/reconnect）→ 验证 agent 下一次 LLM 请求使用新 model 名

---

> **审批门禁**: ✅ Spec 完整 — 4 Requirements / 9 Scenarios / 4 Invariants / 4 Acceptance / 4 E2E / Closure Checklist 8 项 + ADDED Requirements 16 条 / 33 Scenarios（prototype 反推）+ §6 ADDED cross-cutting 3 Requirements / 9 Scenarios（后端业务逻辑契约）。

---

## 6. ADDED Requirements (后端业务逻辑契约 — 跨前端的 cross-cutting)

> **追溯**: §1-§4 (REQ-1~4) 覆盖 system_settings 表 CRUD / agent LLM schema / SettingsPage 入口 / store 持久化语义；§5 (REQ-SETTINGS-*) 覆盖 UI 布局 / 状态机 / 错误边界 / 默认值键表等前端契约。
> **本节 (REQ-SETTINGS-BE-03~05)**: 聚焦 **前端 UI 行为 → 后端持久化 / 并发约束 / 广播** 的 cross-cutting 业务逻辑层（不是 SQL migration，也不是按钮 hover 颜色），是 §1-§4 与 §5 之间的桥。
> **来源**: §5 REQ-SETTINGS-STORE-01 提到 `staleTime=30s`、`cacheTime=5min`、`retry=1`，但**未规定 5 类控件的写防抖策略表**、未规定后端 ETag 乐观锁、未规定 agent reconnect 触发路径。本节补充这三类缺口。
> **模块缩写**: `SETTINGS`

### Requirement: REQ-SETTINGS-BE-03 — 5 类控件写防抖策略表 + write-behind 批量合并 (ADDED by 后端业务逻辑反推)

> 来源: §5 REQ-SETTINGS-STORE-01 规定 store 行为但未细化"哪些控件需要 debounce、哪些不需要"；§5 REQ-SETTINGS-CFG-02 重置默认走 bulk 端点但未提及连续操作场景（用户在 5s 内连续修改 3 个 key 是否会被打散）。多 Tab/多窗口同时编辑同一 key 时，单纯依靠 PUT 也会产生覆盖风险。

**5 类控件写防抖策略表**（覆盖 §5 全部 6 种 controlType + 1 个跨标签页 broadcast）：

| 控件类型 / 场景 | 防抖策略 | 延迟 | 合并语义 | 触发时机 |
|----------------|---------|------|---------|---------|
| `toggle` / `segmented` / `dropdown` | **不防抖**（fire-and-forget PUT） | 0ms | 单 key 单请求 | 控件值变化即 PUT |
| `stepper` 按钮级 | **不防抖**（每次点击单 PUT） | 0ms | 无 | 用户点击 [+] / [-] 即 PUT |
| `text` / `text+browse` | **debounce 300ms** + PUT | 300ms | 仅最后一次输入 | 用户停止输入 300ms 后 PUT |
| `button`（重置默认/导出）| **不防抖** | 0ms | 触发 bulk 或 download | 点击即触发 |
| 跨标签页同步 signal | **localStorage broadcast**（storage event） | 0ms | 立即同步 | setConfig 成功后立即 broadcast |

#### Scenario: Toggle 控件 fire-and-forget PUT（不防抖）

- **WHEN** 用户点击 `agent.failover` Toggle 从 `false` 切到 `true`
- **AND** 控件立即乐观更新为 `true`（来自 REQ-SETTINGS-STATE-01 saving 状态）
- **THEN** 前端 `setConfig("agent.failover", true)` 立即触发 `PUT /api/v1/config/agent.failover` body `{"value":"true"}`，无 debounce 延迟
- **AND** PUT 返回 5xx → 控件回弹至 `false`（来自 REQ-SETTINGS-ERR-01），不进行重试（避免 5xx 后用户主动再次点击的请求被错误合并）

#### Scenario: Text 控件 300ms debounce 仅提交最后一次输入

- **WHEN** 用户在 `storage.model_dir` 输入框连续输入字符（`D:` → `D:\M` → `D:\Mo` → `D:\Mod` → `D:\Mode` → `D:\Model`）
- **AND** 相邻字符间隔 < 300ms
- **THEN** 前端 `setConfig` 通过 lodash.debounce 包裹（300ms leading=false, trailing=true）
- **AND** 300ms 内所有字符变更仅产生 1 次 PUT（最后一次输入 `D:\Model`），前 5 次 PUT 被丢弃
- **AND** PUT 成功后 `queryClient.invalidateQueries(["config", "storage.model_dir"])` + 控件退出 `saving` 状态（来自 REQ-SETTINGS-STORE-01）

#### Scenario: 同一 key 连续 PUT 被合并（同 value 跳过）

- **WHEN** 用户在 200ms 内连续两次将 `ui.theme` 从 `dark` 改为 `light`（第 1 次 PUT 在第 0ms、第 2 次 PUT 在第 200ms）
- **AND** Toggle 不防抖，因此两次 PUT 都会发出
- **THEN** 前端在 setConfig 调用前比较 `newValue === store.configMap[key]`，若相同则跳过 PUT（来自 React 18 useEffect dependency 比较）
- **AND** 后端 PUT 是幂等的（upsert），重复 PUT 不产生新版本号（来自 REQ-SETTINGS-BE-04 ETag）
- **AND** net 效果：仅产生 1 次实际 PUT + 1 次 invalidateQueries

#### Scenario: bulk reset 200ms 内连续点击防抖

- **WHEN** 用户点击 footer "重置默认" 按钮（来自 REQ-SETTINGS-CFG-02）
- **AND** 按钮在 PUT 进行中（`saving` 状态）被禁用（`disabled` 属性）
- **THEN** 第 2 次点击（200ms 后按钮恢复）触发新的 bulk 端点 + invalidation
- **AND** 后端 bulk 事务原子性保证（来自 REQ-SETTINGS-BE-01）：第 1 次 bulk 提交失败 → 第 2 次 bulk 重置会重试覆盖部分已写入的 key（最终一致性）

#### Scenario: 跨标签页 storage event broadcast 立即触发（不防抖）

- **WHEN** 标签页 A 调用 `setConfig("agent.default_model", "gpt-4o")` 成功（PUT 200）
- **AND** 前端立即 `localStorage.setItem("config-sync-signal", JSON.stringify({key:"agent.default_model", value:"\\"gpt-4o\\"", ts:Date.now()}))`
- **THEN** 标签页 B 在 500ms 内通过 storage event 接收 → 解析合法 JSON → key 匹配 → `queryClient.invalidateQueries(["config", "agent.default_model"])` + refetch + UI 更新（来自 REQ-SETTINGS-ERR-02）
- **AND** broadcast 不参与 debounce，因为 storage event 本身已由浏览器实现异步分发（无需前端额外延迟）

### Requirement: REQ-SETTINGS-BE-04 — system_settings 乐观锁 (ETag / version) + 412 Conflict 处理 (ADDED by 后端业务逻辑反推)

> 来源: 多窗口/多 Tab 同时编辑同一 config key 时，单纯依靠 PUT upsert 会产生覆盖（无版本概念）。00-01 REQ-23 在 `user_layout` 表上引入了 ETag/乐观锁；system_settings 表同样需要此机制以保证审计可追溯。

#### Scenario: PUT /api/v1/config/{key} 乐观锁（If-Match ETag）

- **WHEN** 前端 PUT config 携带 header `If-Match: "<version>"`（首次 GET 响应中由后端签发的 version 字段）
- **AND** body = `{"value": "<json-string>"}`
- **THEN** 后端在 SQLite `system_settings` 表上比较 `version` 列；匹配 → version+1 + 200 + 新 ETag；不匹配 → 412 Precondition Failed + `AppError::Conflict` 信封 `{error:"version_conflict", detail:"current version is <latest>", latest_value:"<latest json>"}`
- **AND** 前端收到 412 → 自动 GET 最新版本（返回 200 + 新 ETag）→ 合并字段（非冲突字段保留本地，冲突字段使用 latest_value）→ 重试一次 PUT
- **AND** 二次重试仍 412 → 放弃并 StatusBar 红字提示"配置被其他实例覆盖，请刷新页面"

#### Scenario: DELETE /api/v1/config/{key} 不参与 ETag 检查（幂等优先）

- **WHEN** 前端 DELETE config 不携带 If-Match header（来自 REQ-SETTINGS-BE-02 DELETE 幂等语义）
- **THEN** 后端跳过 version 检查直接 DELETE，返回 200 + `{"deleted": <bool>}`（即使 key 已被其他实例删除也仍返回 200）
- **AND** 若需要审计追溯（哪个实例先删除）→ 后端在 system_settings_audit 表追加记录 `(key, action="delete", actor_instance_id, occurred_at)`，不阻塞 DELETE 响应

#### Scenario: bulk 端点不参与 ETag（全量覆盖语义）

- **WHEN** 前端 `POST /api/v1/config/bulk` body = `{"items":[{key, value}, ...]}`（来自 REQ-SETTINGS-BE-01）
- **AND** bulk 请求不携带 If-Match header（重置默认场景天然覆盖所有 key）
- **THEN** 后端在单个 SQLite 事务中执行全部 upsert（version 各自 +1）+ 返回 200 + `{"items_written": <n>, "items_failed": []}` 信封
- **AND** 若任一 value 非合法 JSON → 事务回滚（来自 REQ-SETTINGS-BE-01），version 不递增

### Requirement: REQ-SETTINGS-BE-05 — agent LLM 配置变更触发 reconnect (EventBus + agent reconnect signal) (ADDED by 后端业务逻辑反推)

> 来源: §1 REQ-2 规定 agent 重连时读取新默认值，但未规定"何时触发 reconnect"。如果用户在前端修改 `agent.default_model` 后，agent 不主动重连，新值就永远不生效（用户必须手动 disconnect 再 connect，体验差）。

#### Scenario: 修改 agent.* key 触发后端 emit agent:reconnect 事件

- **WHEN** 前端 PUT `/api/v1/config/agent.default_model` 成功（200 + 新 version）
- **AND** key 前缀匹配 `agent.*`（即 `agent.default_model` / `agent.default_provider` / `agent.system_prompt_suffix` / `agent.api_timeout` / `agent.concurrency` / `agent.failover`）
- **THEN** 后端在 `EventBus` 上 emit `agent:reconnect` 事件 payload `{reason:"config_changed", changed_key:"agent.default_model", new_value:"\\"claude-sonnet-4\\""}`
- **AND** agent sidecar（Python 或 Rust 实现）订阅 `agent:reconnect` 事件 → 收到事件后执行 disconnect → reconnect 流程（不重启 Python sidecar 进程，仅重置 LLM provider session）
- **AND** reconnect 完成后 agent 发起一次"心跳"调用 `/api/v1/agent/health` 确认新 model 生效，UI StatusBar 显示"agent 已使用新 model: claude-sonnet-4"

#### Scenario: agent.* key 修改不触发侧车重启（INV-SET-02 加固）

- **WHEN** 用户连续修改 `agent.default_model` 三次（gpt-4o → claude-sonnet-4 → gpt-4o-mini）间隔 < 1s
- **AND** 后端 EventBus 触发三次 `agent:reconnect` 事件
- **THEN** agent sidecar 对三次事件做 500ms 去重合并（debounce trailing）：仅最后一次（gpt-4o-mini）触发实际 reconnect
- **AND** Python sidecar 进程不重启（仅断开重连 LLM session），与 INV-SET-02 "无需重启 Python sidecar" 一致
- **AND** sidecar 在 reconnect 期间不阻塞 EventBus 其他事件（如 telemetry 上报、toast 推送）的处理

#### Scenario: 非 agent.* key 修改不触发 reconnect

- **WHEN** 前端 PUT `/api/v1/config/ui.theme` 或 `storage.model_dir` 或 `task_queue.concurrency` 成功
- **AND** key 前缀**不匹配** `agent.*`
- **THEN** 后端**不** emit `agent:reconnect` 事件；agent sidecar 继续使用旧 model；用户修改仅影响 UI 渲染或后台任务调度
- **AND** 这避免了不必要的 reconnect（每次改主题都重连会浪费 LLM session token），与 INV-SET-04 "system_settings 表 PUT 自动 upsert" 的最小变更原则一致

#### Scenario: agent reconnect 失败回滚 + 状态回显

- **WHEN** agent sidecar 收到 `agent:reconnect` 事件后尝试重连
- **AND** 重连失败（LLM provider 返回 401/429/5xx 持续 3 次）
- **THEN** agent sidecar emit `agent:reconnect:failed` 事件 payload `{failed_key:"agent.default_model", error:"401 unauthorized", attempted_at:ISO8601}`
- **AND** 后端在 SSE `text/event-stream` 上 forward `event: agent-error` payload 给前端
- **AND** 前端收到 → StatusBar 红字 "agent 重连失败: 401 unauthorized，已回滚到旧 model" + StatusBar 维持 5s
- **AND** 后端 system_settings 表中的 `agent.default_model` **保留**新值（用户选择应当持久化），但 agent runtime 仍使用旧 model 直到下次成功 reconnect

---