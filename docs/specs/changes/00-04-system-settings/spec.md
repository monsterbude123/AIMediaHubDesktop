---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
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

- `get(key)` → 走 react-query cache（swr 策略，优先缓存命中）
- `set(key, value)` → `PUT /api/v1/config/{key}` + query invalidation
- 跨标签页同步：监听 `storage` event（4 边界处理：正常 / null / 非法 JSON / key 不匹配）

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

- [ ] **Playwright: 单页 CRUD 闭环** — 打开 Settings → 修改 `agent.default_model` → 确认 UI 展示新值 → F5 reload → 确认值不变
- [ ] **Playwright: 跨标签页同步** — 两个 tab 打开 Settings → tab A 修改 `ui.theme` → tab B 的 UI 在 500ms 内自动更新
- [ ] **Playwright: bulk 写入 + 事务回滚** — `POST /api/v1/config/bulk` 含 3 条合法配置 → 验证 3 条全部可 GET；再发一条含非法 JSON 的 bulk → 验证 0 条写入，原有 3 条不受影响
- [ ] **Playwright: agent 重连生效** — 修改 `agent.default_model` → 触发 agent reconnect（或 disconnect/reconnect）→ 验证 agent 下一次 LLM 请求使用新 model 名

---

> **审批门禁**: ✅ Spec 完整 — 4 Requirements / 9 Scenarios / 4 Invariants / 4 Acceptance / 4 E2E / Closure Checklist 8 项
