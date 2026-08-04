---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
---

# 01-01-ai-services — Spec（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-030](docs/adr.md#adr-030) + 26-ui-redesign UI

## Requirements

### REQ-1: Provider CRUD

`ai_service_configs` 表结构（已存在），新增 4 端点：

- `GET /api/v1/ai-services` — 列表（过滤 enabled / type）
- `POST /api/v1/ai-services` — 注册（base_url + name + protocol = "openai"）
- `PUT /api/v1/ai-services/{id}` — 更新
- `DELETE /api/v1/ai-services/{id}` — 删除（受限：被 agent 引用的 provider 不允许删）

### REQ-2: Key 管理 + 加密

`ai_service_keys` 表结构（已存在）：

- `POST /api/v1/ai-services/{id}/keys` — 添加 Key（明文 → AES-256-GCM 加密存储）
- `GET /api/v1/ai-services/{id}/keys` — 列表（隐藏后 4 位）
- `DELETE /api/v1/ai-services/{id}/keys/{key_id}` — 删除

策略：

- **round_robin**: 循环轮询
- **failover**: 按顺序尝试，主失败切备
- **priority**: 按 priority 字段选最低编号

### REQ-3: 模型发现

`POST /api/v1/ai-services/{id}/refresh-models` → 调 `/v1/models` 列表，写入 `ai_service_models` 表（待建）。
返回 `{added: N, removed: M, unchanged: K}`。

### REQ-4: Chat 端点（编排层入口）

`POST /api/v1/ai-services/{id}/chat`：

- body: `{ model, messages, stream, max_tokens, temperature }`
- 鉴权：agent 必须提供 `agent.session_id`（HITL 中断用）
- 返回 SSE 流（stream=true）或同步 JSON（stream=false）

### REQ-5: 故障转移语义

- 主 Key 失败时，5xx/网络错误切到下一个 Key（最多 3 次）
- 全部 Key 失败 → 返回 503（不重试）
- 4xx 不切 Key（用户错误）

## Invariants（Stub）

- **INV-AI-01**: Key 永不明文返回 API（必须后 4 位脱敏）
- **INV-AI-02**: Provider 必须有至少 1 个活跃 Key 才能被 agent 调用
- **INV-AI-03**: agent 调用记录必须在 `ai_service_usage_log` 表（每日聚合）

## 4. ADDED Requirements (prototype 反推)

> **变更范围**: 由 prototype HTML (`aigc-desktop-ui.design/pages/ai-services.html`) 反推，对骨架 REQ-1~REQ-5 进行 UI 层 + 持久化层 + 并发约束 + 错误边界 + API 行为的细粒度补全。**权威实现**:
> - 前端: `src/features/ai-services/` (Zustand store + React 组件)
> - 后端: `src-tauri/src/api/ai_services.rs` + `src-tauri/src/services/ai_services.rs`
> - DB 表: `ai_service_configs` / `ai_service_keys` / `ai_service_models` / `ai_service_usage_log`

### Requirement: REQ-AISVC-UI-01 — Provider 卡片列表渲染 + 健康状态灯

Provider 卡片网格（grid grid-cols-2 gap-3）根据 provider 健康状态渲染 5 种视觉态（online / offline / timeout / not_configured / loading），卡片右上角徽章颜色严格对应状态机。

#### Scenario: 4 Provider 混合状态渲染

- **GIVEN** `ai_service_configs` 表存在 4 条记录（ComfyUI online、OpenAI online、Gemini online、SD API timeout）
- **AND** `ai_service_usage_log` 聚合显示 ComfyUI 1,234/99.2%/1.2s、OpenAI 5,678/98.5%/2.1s、Gemini 3,210/99.8%/1.8s、SD API 2,334/0%/超时
- **WHEN** `AIServicesView` 挂载，调用 `aiServiceStore.fetchProviders()`
- **THEN** 4 张卡片按 ComfyUI → OpenAI → Gemini → SD API 顺序渲染
- **AND** ComfyUI/OpenAI/Gemini 3 张卡片右上角徽章显示 `<check-circle-2>` + 文案「在线」+ 背景 `var(--aigc-primary-muted)` + 前景 `var(--aigc-state-success)`
- **AND** SD API 卡片徽章显示 `<x-circle>` + 文案「离线」+ 背景 `rgba(239,68,68,0.15)` + 前景 `var(--aigc-state-error)`
- **AND** 每张卡片显示「请求 / 成功率 / 平均延迟」3 列指标 + 「配置 / 测试连接」2 按钮（离线态第二按钮文案替换为「重新连接」且背景 `var(--aigc-primary-muted)` 前景 `var(--aigc-primary)`）

#### Scenario: 未配置 Provider 灰色占位态

- **GIVEN** `ai_service_configs` 表存在 1 条 `enabled=0` 且无活跃 Key 的 provider（如 HuggingFace）
- **WHEN** Provider 列表渲染
- **THEN** 该 provider 在 Sidebar 显示灰色 dot（`background:var(--aigc-muted-foreground);opacity:0.5`）+ 副标题「未配置」
- **AND** 不在「已配置 Provider」卡片网格中渲染
- **AND** 不计入「活跃 Provider 3/4」分母

#### Scenario: Loading 骨架屏

- **GIVEN** `aiServiceStore.fetchProviders()` 首次调用未返回
- **WHEN** `isLoading=true`
- **THEN** 「已配置 Provider」标题下方渲染 N 张 skeleton 卡片（`animate-pulse` + `bg-muted`），N = 上一次缓存数量（默认 4）
- **AND** 「服务概览」4 列数字显示 `bg-muted` 占位条，不显示具体数值

### Requirement: REQ-AISVC-UI-02 — Sidebar Tab 切换 + Provider 选中态

Sidebar 双 Tab「Provider 列表 / 密钥管理」互斥选中；Provider 列表项点击后写入 `selectedProviderId` store 字段，触发右侧 Detail Panel 重渲染。

#### Scenario: Provider 列表项点击选中

- **GIVEN** Sidebar 渲染 5 个 Provider（ComfyUI / OpenAI / Gemini / SD API / HuggingFace）
- **AND** ComfyUI 当前选中（背景 `var(--aigc-sidebar-accent)`）
- **WHEN** 用户点击 OpenAI 列表项
- **THEN** `aiServiceStore.setSelectedProviderId('openai-uuid')` 触发
- **AND** OpenAI 列表项背景切换为 `var(--aigc-sidebar-accent)`，ComfyUI 列表项背景移除
- **AND** 右侧 `#ai-provider-detail` Panel header 文案从「ComfyUI 配置」变为「OpenAI 配置」
- **AND** 右侧 Panel 6 属性（端点地址 / 状态 / 延迟 / 密钥数 / 支持模型 / 最后检测）按 OpenAI 数据重新渲染
- **AND** 切换不丢失筛选状态（Zustand persist 保护 — INV-STORE-02）

#### Scenario: 密钥管理 Tab 切换

- **GIVEN** Sidebar 双 Tab 当前选中「Provider 列表」
- **WHEN** 用户点击「密钥管理」Tab
- **THEN** Tab 下划线（`background:var(--aigc-primary);border-radius:1px`）从「Provider 列表」移至「密钥管理」
- **AND** Tab 文字颜色从 `var(--aigc-primary)` 切换为 `var(--aigc-muted-foreground)`
- **AND** Provider 列表区域替换为密钥管理视图（占位即可，detail 在 REQ-AISVC-KEY-*）

### Requirement: REQ-AISVC-HEALTH-01 — Provider 健康状态轮询 + 状态机

Provider 健康状态由后端 `GET /api/v1/ai-services/{id}/health` 提供，前端 `useProviderHealth` Hook 以 30s 间隔轮询，并维护 5 态状态机（unknown / checking / healthy / degraded / unhealthy）。

#### Scenario: 5 态状态机转换

- **GIVEN** ComfyUI provider 当前状态 = `unknown`
- **WHEN** 首次轮询 `GET /api/v1/ai-services/{id}/health` 返回 `{status: 'healthy', latency_ms: 12, checked_at: '2026-07-29T16:45:12Z'}`
- **THEN** 状态机转为 `healthy`，dot 颜色 `var(--aigc-state-success)`，副标题显示「在线 · 延迟 12ms」
- **AND** 30s 后下一次轮询 → 进入 `checking` 短暂态（dot 灰色脉冲）→ 返回后转 `healthy`/`degraded`/`unhealthy`

#### Scenario: 连续 3 次超时转 degraded

- **GIVEN** SD API provider 当前状态 = `healthy`
- **WHEN** 连续 3 次轮询均返回 504 Gateway Timeout（间隔 30s）
- **THEN** 状态机第 1 次失败进入 `degraded`（dot 黄色 `var(--aigc-state-warning)`，副标题「降级 · 重试中」）
- **AND** 第 2 次失败保持 `degraded`，刷新「最后检测」时间戳
- **AND** 第 3 次失败转 `unhealthy`（dot 红色 `var(--aigc-state-error)`，副标题「离线 · 超时」）
- **AND** 触发 `emit_diagnostic_issue(level=Error, source=aigc, description="Provider SD API 离线")` 一次（cooldown 60s）

#### Scenario: SSE 断开时暂停轮询

- **GIVEN** Tauri 主进程 SSE 日志流意外断开（`logs:status.status !== 'open' && status !== 'connecting'`）
- **WHEN** `useProviderHealth` 通过 SSE 状态订阅检测到 disconnect
- **THEN** `isPaused=true` + `clearInterval(healthTimer)` 立即执行
- **AND** 所有 Provider dot 状态冻结在当前值
- **AND** **不触发** `degraded` 误报（避免 SSE 抖动产生大量无效告警 — INV-HEALTH-02）
- **WHEN** SSE 重连 `status: 'open'`
- **THEN** `isPaused=false` + 立即重启 `healthTimer`，对所有 Provider **全量扫描一次**（不等下一个 tick）

### Requirement: REQ-AISVC-ERR-01 — 错误边界（卡片级 + 面板级）

AI 服务模块两层错误边界：单 Provider 卡片渲染失败不影响其他卡片；Detail Panel 渲染失败 fallback 到重试 UI。

#### Scenario: 单卡片渲染异常不波及其他

- **GIVEN** ComfyUI 卡片因数据缺失（`usage_log=null`）触发 React render exception
- **WHEN** 4 张卡片网格渲染
- **THEN** ComfyUI 卡片被 `ProviderCardErrorBoundary` 捕获，显示 fallback「卡片加载失败 [重试]」按钮
- **AND** OpenAI / Gemini / SD API 3 张卡片正常渲染，不受波及
- **AND** 「服务概览」4 列指标正常渲染（属于父级边界）

#### Scenario: Detail Panel 渲染失败 fallback

- **GIVEN** 用户点击 HuggingFace 列表项（无配置数据），`ProviderDetail` 组件渲染时 `endpoint=null` 抛 TypeError
- **WHEN** Detail Panel 渲染
- **THEN** `ProviderDetailErrorBoundary` 捕获，fallback UI 显示「配置数据缺失，请先在 Provider 列表完成配置」+ 「关闭」按钮（lucide `<x>` 图标）
- **AND** 点击「关闭」调用 `aiServiceStore.clearSelectedProviderId()`，Detail Panel 显示空白占位

#### Scenario: Provider 删除被引用时拒绝

- **GIVEN** `ai_service_configs` 表存在 ComfyUI provider，`agents` 表存在 2 条记录 `model_provider='comfyui-uuid'` 引用该 provider
- **WHEN** 用户点击「删除」按钮调用 `DELETE /api/v1/ai-services/comfyui-uuid`
- **THEN** 后端校验引用计数 > 0，返回 `409 Conflict` + `AppError::User { code: 200001, message: "Provider 已被 2 个 agent 引用，无法删除", ... }`
- **AND** 前端收到 409，弹出 error toast「无法删除：被 2 个 agent 引用」
- **AND** Provider 列表项保留，Detail Panel 关闭删除确认对话框

### Requirement: REQ-AISVC-KEY-01 — API Key 加密存储 + 可见性切换

API Key 明文经前端 HTTPS 提交到后端，后端用 AES-256-GCM 加密存储；列表接口返回「后 4 位脱敏」字符串；Detail Panel 提供「显示/隐藏」切换按钮。

#### Scenario: Key 添加加密存储

- **GIVEN** 用户在「添加 Key」对话框输入 `sk-proj-abc123def456ghi789jkl012mno`
- **WHEN** 提交 `POST /api/v1/ai-services/openai-uuid/keys` body `{key: 'sk-proj-abc123def456ghi789jkl012mno', label: 'primary'}`
- **THEN** 后端校验明文长度 20-200 字符
- **AND** 生成随机 nonce (12 bytes) + AES-256-GCM 加密 → `ciphertext + auth_tag`
- **AND** SQL `INSERT INTO ai_service_keys (provider_id, key_ciphertext, key_nonce, key_label, created_at) VALUES (?, ?, ?, ?, ?)`
- **AND** 响应 `201 Created` + `{success: true, data: {key_id: '...', label: 'primary', last4: 'jkl0'}}`

#### Scenario: Key 列表脱敏显示

- **GIVEN** `ai_service_keys` 表存在 4 条 OpenAI Key（label: primary/backup1/backup2/backup3）
- **WHEN** 客户端请求 `GET /api/v1/ai-services/openai-uuid/keys`
- **THEN** 响应 `200` + `{success: true, data: {keys: [{key_id, label, last4: 'jkl0', created_at, last_used_at}, ...]}}`
- **AND** **不含** `key_ciphertext`、完整 `key` 明文（INV-AI-01）
- **AND** Sidebar Provider 列表项副标题显示「在线 · 4 个密钥」（数字 = keys.length）

#### Scenario: Key 显示/隐藏切换

- **GIVEN** Detail Panel 显示 OpenAI 密钥列表，4 条 key 全部脱敏为 `****jkl0`
- **WHEN** 用户点击「显示密钥」按钮（lucide `<eye>` 图标）
- **THEN** 4 条 key 切换为完整明文显示（仍受 INV-AI-01 保护，仅前端临时缓存）
- **AND** 按钮图标切换为 `<eye-off>` + 文案「隐藏密钥」
- **WHEN** 用户再次点击
- **THEN** 切换回脱敏态
- **AND** Detail Panel 卸载（切换 Provider / 关闭）时清除前端明文缓存

### Requirement: REQ-AISVC-HEALTH-02 — 测试连接（连通性 + 延迟测量）

Detail Panel「测试连接」按钮触发 `POST /api/v1/ai-services/{id}/test`，返回 `{status, latency_ms, http_code, error?}`，前端展示 toast + 更新「最后检测」时间戳。

#### Scenario: 测试成功显示延迟

- **GIVEN** OpenAI provider 当前状态 `healthy`，Detail Panel 显示
- **WHEN** 用户点击「测试连接」按钮
- **THEN** 按钮变为 disabled + 显示 spinner（lucide `<loader-2 class="animate-spin">`）+ 文案「测试中」
- **AND** 后端发起 `GET <base_url>/v1/models` 带 Key，HTTP 200，延迟 215ms
- **AND** 响应 `{status: 'healthy', latency_ms: 215, http_code: 200, checked_at: '2026-07-29T16:50:00Z'}`
- **AND** 前端 toast success「OpenAI 连接成功（215ms）」
- **AND** Detail Panel「延迟」字段从「2.1s」更新为「215ms」+ 「最后检测」时间戳更新

#### Scenario: 测试失败错误边界

- **GIVEN** SD API provider 当前状态 `unhealthy`，Detail Panel 显示
- **WHEN** 用户点击「重新连接」按钮
- **THEN** 后端发起 `GET <base_url>/v1/models` 10s 超时 → 连接拒绝
- **AND** 响应 `{status: 'unhealthy', latency_ms: null, http_code: 0, error: 'Connection timeout after 10s'}`
- **AND** 前端 toast error「SD API 连接失败：Connection timeout after 10s」
- **AND** Provider 卡片保持「离线」徽章，按钮文案「重新连接」不变
- **AND** 「最后检测」时间戳更新为本次失败时刻

### Requirement: REQ-AISVC-BE-01 — Chat 端点失败重试 + cooldown

`POST /api/v1/ai-services/{id}/chat` 触发 5xx/网络错误时，按 `failover` 策略轮询同 provider 其他 Key（最多 3 次），全部失败后标记 cooldown 60s。

#### Scenario: failover 三 Key 第一失败

- **GIVEN** `ai_service_configs` 表存在 OpenAI provider，配置 `key_strategy=failover`
- **AND** `ai_service_keys` 表存在 3 条 Key（k1/k2/k3，k1 priority=1、k2 priority=2、k3 priority=3）
- **AND** 模拟 k1 因 OpenAI 速率限制返回 429
- **WHEN** `POST /api/v1/ai-services/openai-uuid/chat` body `{model: 'gpt-4o', messages: [...], stream: false}`
- **THEN** Step 1: 选 k1 → 429 → 标记 k1 cooldown 60s（`UPDATE ai_service_keys SET cooldown_until=? WHERE key_id=k1`）
- **AND** Step 2: 选 k2 → 200 → 响应 `{success: true, data: {content: '...', fallback: true, used_key_id: 'k2', request_id: '...'}}`
- **AND** SSE 流式场景下首个 chunk 携带 `ai-service:fallback {used_key_id: 'k2'}` 元事件

#### Scenario: 全部 Key 失败返回 503

- **GIVEN** OpenAI provider 配置 3 Key 全 cooldown 中
- **WHEN** `POST /api/v1/ai-services/openai-uuid/chat`
- **THEN** 校验所有 Key `cooldown_until > now`，**跳过 cooldown 中的 Key**
- **AND** 若所有 Key 都在 cooldown → 直接返回 `503 Service Unavailable` + `AppError::User { code: 200002, message: "所有 Key 都在 cooldown 中（k1: 45s, k2: 30s, k3: 12s）", ... }`
- **AND** **不重试** cooldown 结束的等待（避免无限循环）

#### Scenario: 4xx 用户错误不切 Key

- **GIVEN** 用户请求 `POST chat` body `{model: 'gpt-999-invalid', messages: [...]}` （无效 model 名）
- **WHEN** 后端用 k1 调用 OpenAI → 400 Bad Request `model not found`
- **THEN** **不切 Key**（INV-AI-04 — 4xx 是用户错误而非 provider 问题）
- **AND** 直接返回 400 + `AppError::User { code: 200003, message: "model not found", ... }`

### Requirement: REQ-AISVC-STORE-01 — Zustand store 持久化 + 降级

`aiServiceStore` 关键字段（`selectedProviderId` / `filterType` / `sortBy` / `viewMode`）经 Zustand `persist` 中间件写入 localStorage（key: `aigc-ai-services-store-v1`）。

#### Scenario: 选中状态持久化

- **GIVEN** 用户在 AI 服务页面选中 OpenAI（`selectedProviderId='openai-uuid'`）
- **WHEN** Zustand `persist` 触发
- **THEN** `localStorage['aigc-ai-services-store-v1']` 写入 `{state: {selectedProviderId: 'openai-uuid'}, version: 1}`
- **AND** 页面刷新后从 localStorage 恢复选中，Detail Panel 直接显示 OpenAI 配置（无 Loading 闪烁）

#### Scenario: localStorage 不可用降级内存

- **GIVEN** 浏览器禁用 localStorage（如隐私模式）
- **WHEN** Zustand `persist` 写入失败
- **THEN** 捕获 `SecurityError` / `QuotaExceededError`，降级为内存 store（INV-STORE-02 — 不崩溃）
- **AND** console.warn 输出 `aigc-ai-services-store-v1 persist failed: <error>`

### Requirement: REQ-AISVC-CRUD-01 — Provider 增删改 + 引用保护

Provider CRUD 端点 + 「被 agent 引用时不允许删除」约束（已在 REQ-1 骨架提及，本 Requirement 补全 BDD）。

#### Scenario: 创建 Provider 校验 URL 格式

- **GIVEN** 用户提交 `POST /api/v1/ai-services` body `{name: 'NewProvider', base_url: 'not-a-url', protocol: 'openai'}`
- **WHEN** handler 校验 `url::Url::parse(base_url)`
- **THEN** 返回 `400 Bad Request` + `AppError::User { code: 200004, message: "base_url 格式非法: not-a-url", ... }`

#### Scenario: 更新 Provider 触发模型重发现

- **GIVEN** 已存在 OpenAI provider（`id=openai-uuid`，`base_url='https://api.openai.com/v1'`）
- **WHEN** 用户更新 `base_url='https://api.openai.com/v2'`（OpenAI 新版端点）
- **THEN** `PUT /api/v1/ai-services/openai-uuid` 成功后自动触发 `POST /api/v1/ai-services/openai-uuid/refresh-models`
- **AND** 响应 `{success: true, data: {provider: {...}, models_refreshed: {added: N, removed: M, unchanged: K}}}`

#### Scenario: 批量启用/禁用

- **GIVEN** 4 个 Provider 当前 enabled 状态 [true, true, true, false]
- **WHEN** 用户在 Provider 列表勾选 OpenAI + Gemini 点击「批量禁用」
- **THEN** 并发调用 `PUT /api/v1/ai-services/{id}` 设置 `enabled=false`（最多 6 并发）
- **AND** 完成后 Provider 列表显示「活跃 Provider 1/4」（仅 ComfyUI）+ StatusBar 「已连接」dot 变灰

---

### Requirement: REQ-AISVC-STATE-02 — Provider 健康检查五态机与冷却门禁 (Capability: provider-health-state-machine)

每个 Provider 的健康状态 MUST 严格使用 `unknown`、`checking`、`healthy`、`degraded`、`unhealthy`，并仅允许 `unknown|healthy|degraded|unhealthy → checking` 与 `checking → healthy|degraded|unhealthy`；冷却期内禁止进入 `checking`。

#### Scenario: 首次加载从 unknown 进入 checking

- **GIVEN** 应用完成 Provider 列表加载且 Provider 为启用状态，内存健康状态初始化为 `unknown`
- **WHEN** 首次健康扫描触发且 `cooldown_until` 为空或早于当前时间
- **THEN** Provider 原子转换为 `checking` 并发起一次最长 10 秒的健康请求
- **AND** 卡片、详情面板与状态栏同步显示检测中，禁止并发发起第二次检查

#### Scenario: checking 按延迟阈值转换为 healthy 或 degraded

- **GIVEN** Provider 当前状态为 `checking` 且健康请求返回 HTTP 2xx
- **WHEN** 端到端延迟小于或等于 3000ms
- **THEN** 状态转换为 `healthy`，连续失败计数清零并记录 `last_checked_at`
- **AND** 延迟大于 3000ms 且小于或等于 10000ms 时改为 `degraded`，界面显示黄色状态与实测延迟

#### Scenario: checking 连续失败转换为 unhealthy 并开启冷却

- **GIVEN** Provider 当前状态为 `checking`，滚动 60 秒窗口内已存在 2 次网络错误、HTTP 5xx 或 10 秒超时
- **WHEN** 第 3 次健康请求再次发生上述失败，或任意一次返回 HTTP 401/403
- **THEN** 状态转换为 `unhealthy`，写入服务端字段 `cooldown_until = now + 60s`
- **AND** 卡片显示离线，重新连接按钮展示剩余冷却秒数且不可调用上游服务

#### Scenario: 冷却到期后重新检查并恢复

- **GIVEN** Provider 为 `unhealthy` 且 `cooldown_until` 已到期
- **WHEN** 下一次 30 秒调度扫描或用户点击重新连接
- **THEN** 状态转换为 `checking` 并只发起一次健康请求
- **AND** 请求成功时转换为 `healthy` 并清空 `cooldown_until`，失败时重新写入 60 秒冷却

### Requirement: REQ-AISVC-ERR-02 — Provider POST/PUT/DELETE 错误边界 (Capability: provider-mutation-errors)

Provider 变更 MUST 在确认成功响应后提交本地状态；网络错误、401 与 409 均保留服务端已确认数据，并通过统一错误 envelope 呈现。

#### Scenario: POST 网络错误不插入临时 Provider

- **GIVEN** 新增 Provider 表单包含合法 `name`、`base_url` 与 `protocol`
- **WHEN** `POST /api/v1/ai-services` 因断网、连接拒绝或 10 秒超时未取得 HTTP 响应
- **THEN** 列表不得插入 Provider，表单保持打开并保留用户输入
- **AND** 界面显示错误码 `AISVC_NETWORK_ERROR` 与重试按钮，不自动重放 POST

#### Scenario: PUT 网络错误回滚编辑态

- **GIVEN** Provider 已存在且用户修改 `base_url` 或启用状态
- **WHEN** `PUT /api/v1/ai-services/{id}` 因断网、连接拒绝或 10 秒超时未取得 HTTP 响应
- **THEN** 卡片和详情面板恢复服务端最近一次确认值
- **AND** 编辑表单保留未保存值并标记保存失败，不触发模型刷新或健康扫描

#### Scenario: DELETE 网络错误保留 Provider 与引用

- **GIVEN** 用户确认删除一个未被 Agent 引用的 Provider
- **WHEN** `DELETE /api/v1/ai-services/{id}` 因断网、连接拒绝或 10 秒超时未取得 HTTP 响应
- **THEN** Provider、密钥、模型与调用统计均保持不变
- **AND** 删除按钮恢复可用并显示 `AISVC_NETWORK_ERROR`，不发起自动第二次 DELETE

#### Scenario: 401 终止变更并要求重新认证

- **GIVEN** 任一 Provider POST、PUT 或 DELETE 请求携带缺失或失效的应用会话凭据
- **WHEN** 服务端返回 HTTP 401 与错误码 `AISVC_UNAUTHORIZED`
- **THEN** 客户端丢弃本次乐观变更并打开重新认证入口
- **AND** 响应和日志不得包含 Provider 密钥明文、主密钥或 Authorization 值

#### Scenario: 409 删除冲突展示引用清单

- **GIVEN** Provider 正被一个或多个 Agent 配置引用
- **WHEN** 客户端调用 `DELETE /api/v1/ai-services/{id}`
- **THEN** 服务端返回 HTTP 409、错误码 `AISVC_PROVIDER_IN_USE` 与 `details.reference_ids`
- **AND** 客户端保留 Provider 并在确认框展示引用数量，禁止级联删除

### Requirement: REQ-AISVC-ERR-03 — 密钥加密失败与冷却调用错误边界 (Capability: credential-and-cooldown-errors)

密钥加解密失败与 Provider 冷却 MUST 采用可判定错误码，失败路径不得落盘、回显或记录凭据明文。

#### Scenario: Key 加密失败执行事务回滚

- **GIVEN** 用户提交一个非空 API Key，服务端已生成 `key_id`
- **WHEN** AES-256-GCM 加密、96-bit nonce 生成或安全凭据库主密钥读取失败
- **THEN** 服务端回滚 `ai_service_keys` 写入并返回 HTTP 500、错误码 `AISVC_KEY_ENCRYPTION_FAILED`
- **AND** 客户端清空密钥输入缓冲区，响应、应用日志与审计日志均不含明文 Key

#### Scenario: cooldown 期间阻止健康检查与业务调用

- **GIVEN** Provider 的 `cooldown_until` 晚于当前时间
- **WHEN** 客户端请求健康检查、Chat、生成、模型刷新或重新连接
- **THEN** 服务端不连接 Provider，上述请求统一返回 HTTP 429 与错误码 `AISVC_PROVIDER_COOLDOWN`
- **AND** 响应头 `Retry-After` 为向上取整的剩余秒数，错误 envelope 的 `details.cooldown_until` 返回 UTC 时间

#### Scenario: Key 解密失败隔离故障 Key

- **GIVEN** 已存密文的认证标签校验失败或安全凭据库主密钥不可用
- **WHEN** 调用编排层读取该 Key
- **THEN** 当前 Key 标记为 `unavailable`，返回内部错误码 `AISVC_KEY_DECRYPTION_FAILED` 并进入既定 failover
- **AND** 若无后续可用 Key，外部响应为 HTTP 503、错误码 `AISVC_NO_USABLE_KEY`，不得返回解密细节

### Requirement: REQ-AISVC-STORE-02 — AI 服务 UI 持久化、恢复与清除语义 (Capability: ai-services-persistence)

前端 MUST 只在 localStorage 键 `aigc-ai-services-store-v1` 保存非敏感偏好；凭据、健康结果、冷却计时器与请求日志不得写入该键。

#### Scenario: reload 从版本化 key 恢复非敏感偏好

- **GIVEN** `aigc-ai-services-store-v1` 包含 `version=1`、`selectedProviderId`、`activeTab`、`detailPanelOpen`、`healthScanEnabled` 与 `updatedAtEpochMs`
- **WHEN** 页面在记录写入后 30 天内重新加载
- **THEN** store 恢复选中 Provider、`providers|keys` Tab 与详情面板开关
- **AND** 健康状态初始化为 `unknown`，随后按 3 秒防抖规则发起扫描

#### Scenario: 超过保留期的数据回退默认值

- **GIVEN** `updatedAtEpochMs` 距当前时间超过 `retentionDays=30` 天
- **WHEN** store 执行 hydration
- **THEN** 删除 `aigc-ai-services-store-v1` 并采用工厂默认值
- **AND** 不从过期记录恢复 Provider 选择、Tab 或面板状态

#### Scenario: 损坏或版本不匹配的数据安全降级

- **GIVEN** localStorage 值不是合法 JSON，或 `version` 不等于 `1`
- **WHEN** store 执行 hydration
- **THEN** 捕获解析错误并采用工厂默认值，页面保持可操作
- **AND** 仅删除 `aigc-ai-services-store-v1`，不得清空同源其他 localStorage 数据

#### Scenario: 页面卸载与应用卸载清除不同数据层

- **GIVEN** 页面持有健康扫描定时器、AbortController 与内存凭据缓存 `aigc-ai-services-credential-cache-v1`
- **WHEN** 页面触发 `beforeunload` 或模块卸载
- **THEN** 取消定时器和在途请求，覆盖并清空内存凭据字节，同时保留非敏感 UI 偏好
- **AND** 应用卸载或执行清除 AI 服务数据时删除 localStorage 键、数据库凭据密文与安全凭据库别名 `aigc.ai-services.credentials.master-key.v1`

### Requirement: REQ-AISVC-CONC-01 — 健康扫描 3 秒防抖与单飞约束 (Capability: health-scan-concurrency)

启动、配置保存、定时扫描与测试连接共享按 Provider 隔离的 3000ms 防抖器，并保证每个 Provider 同时最多一个健康请求。

#### Scenario: 3 秒窗口内多触发合并为一次扫描

- **GIVEN** 同一 Provider 在 3000ms 内连续收到启动、Tab 切换与手动测试连接触发
- **WHEN** 防抖窗口结束
- **THEN** 仅发起一次健康请求，状态只发生一次 `unknown|healthy|degraded|unhealthy → checking` 转换
- **AND** 所有触发方订阅同一个 Promise 结果并接收相同 `last_checked_at`

#### Scenario: 在途扫描期间拒绝并发请求

- **GIVEN** 同一 Provider 已存在一个未完成的健康请求
- **WHEN** 30 秒调度器或用户再次点击测试连接
- **THEN** 不创建第二个网络请求，调用方复用在途请求结果
- **AND** 不增加连续失败计数，也不重复写入健康日志

#### Scenario: 配置变更取消旧端点扫描

- **GIVEN** 旧 `base_url` 的健康请求仍在执行
- **WHEN** PUT 成功保存新 `base_url`
- **THEN** 使用 AbortController 取消旧请求，旧结果不得覆盖 Provider 状态
- **AND** 新端点在 3000ms 防抖后进入 `checking`，10 秒超时从新请求发起时重新计时

### Requirement: REQ-AISVC-CONC-02 — Key failover 三次上限与失败冷却 (Capability: bounded-key-failover)

`failover` 策略 MUST 按优先级尝试最多 3 个不同且启用的 Key；单个业务请求不得重复使用已失败 Key，也不得超过 3 次上游调用。

#### Scenario: 第二或第三个 Key 成功后立即停止

- **GIVEN** Provider 至少有 3 个启用 Key，按 `priority` 升序排列
- **WHEN** 第 1 个 Key 返回 401 或可重试失败，第 2 个或第 3 个 Key 返回 HTTP 2xx
- **THEN** 返回成功 envelope，并记录实际尝试次数与成功 `key_id`
- **AND** 成功后不再调用后续 Key，外部响应不得暴露 Key 标识或密钥尾号

#### Scenario: 可用 Key 超过三个仍限制为三次

- **GIVEN** Provider 有 4 个或更多启用 Key
- **WHEN** 前 3 个 Key 均发生网络错误、HTTP 401、429、5xx 或 10 秒超时
- **THEN** 本次请求在第 3 次失败后终止，第 4 个 Key 不得被调用
- **AND** 返回 HTTP 503、错误码 `AISVC_FAILOVER_EXHAUSTED` 与 `details.attempts=3`

#### Scenario: 请求语义 4xx 不切换 Key

- **GIVEN** 第 1 个 Key 对上游请求返回 HTTP 400、404 或 422
- **WHEN** 响应表明请求参数或模型名无效而非 Key 认证失败
- **THEN** 立即返回对应 4xx 错误，不尝试第 2 个 Key
- **AND** 不增加 Key 失败计数，不写入 Provider 冷却时间

#### Scenario: 三次失败开启 Provider 60 秒冷却

- **GIVEN** 一个业务请求已经尝试 3 个不同 Key 且全部为可重试失败
- **WHEN** failover 达到上限
- **THEN** 原子写入 `cooldown_until = now + 60s` 并将 Provider 转换为 `unhealthy`
- **AND** 60 秒内的新业务请求在选 Key 前返回 `AISVC_PROVIDER_COOLDOWN`，不得触发任何上游调用

### Requirement: REQ-AISVC-API-01 — Provider CRUD 端点、状态码与 envelope (Capability: provider-api-contract)

`GET/POST/PUT/DELETE /api/v1/ai-services` 系列端点 MUST 使用统一 envelope：成功为 `data` 非空、`error=null`，失败为 `data=null`、`error={code,message,details}`；两者均含 `meta={request_id,timestamp}`。

#### Scenario: GET 列表返回过滤结果与分页元数据

- **GIVEN** 数据库存在不同 `enabled` 与 `type` 的 Provider
- **WHEN** 调用 `GET /api/v1/ai-services?enabled=true&type=openai`
- **THEN** 返回 HTTP 200，`data.items` 仅含匹配项且每项包含 `id,name,base_url,protocol,enabled,health_status,cooldown_until`
- **AND** `meta` 包含 `request_id`、UTC `timestamp`、`total`，列表不得包含 Key 密文或明文

#### Scenario: POST 创建与重复冲突使用确定状态码

- **GIVEN** 请求体包含合法 `name`、HTTPS 或 localhost `base_url`、受支持 `protocol`
- **WHEN** 调用 `POST /api/v1/ai-services`
- **THEN** 创建成功返回 HTTP 201 与完整 Provider `data`；字段校验失败返回 422、错误码 `AISVC_VALIDATION_ERROR`
- **AND** 同一规范化 `base_url + protocol` 已存在时返回 HTTP 409、错误码 `AISVC_PROVIDER_DUPLICATE`

#### Scenario: PUT 更新采用完整错误映射

- **GIVEN** 客户端提交 Provider 可更新字段
- **WHEN** 调用 `PUT /api/v1/ai-services/{id}`
- **THEN** 成功返回 HTTP 200 与更新后 `data`；ID 不存在返回 404、错误码 `AISVC_PROVIDER_NOT_FOUND`
- **AND** 版本字段与当前记录不一致时返回 409、错误码 `AISVC_VERSION_CONFLICT`，不得覆盖较新记录

#### Scenario: DELETE 成功、缺失与引用冲突可判定

- **GIVEN** 客户端调用 `DELETE /api/v1/ai-services/{id}`
- **WHEN** Provider 存在且无 Agent 引用
- **THEN** 返回 HTTP 200，`data.deleted_id` 等于请求 ID，关联 Key 与模型在同一事务内删除
- **AND** ID 不存在返回 404 `AISVC_PROVIDER_NOT_FOUND`；存在引用返回 409 `AISVC_PROVIDER_IN_USE`

### Requirement: REQ-AISVC-API-02 — API Key 端点与密文响应契约 (Capability: credential-api-contract)

Key 创建、列表与删除端点 MUST 采用统一 envelope，服务端仅接收一次明文并永久禁止在响应中返回明文、密文、nonce、认证标签或主密钥别名。

#### Scenario: POST Key 加密成功只返回脱敏元数据

- **GIVEN** Provider 存在且请求体包含非空 `api_key`、整数 `priority` 与 `enabled`
- **WHEN** 调用 `POST /api/v1/ai-services/{id}/keys`
- **THEN** 使用 AES-256-GCM 加密并返回 HTTP 201，`data` 仅含 `id,provider_id,masked_value,priority,enabled,created_at`
- **AND** `masked_value` 格式为固定掩码加最后 4 位，数据库事务提交前完成认证标签校验

#### Scenario: GET Key 列表永不返回密码材料

- **GIVEN** Provider 存在多个已加密 Key
- **WHEN** 调用 `GET /api/v1/ai-services/{id}/keys`
- **THEN** 返回 HTTP 200 与按 `priority,id` 排序的脱敏条目
- **AND** JSON 字段中不得出现 `api_key`、`ciphertext`、`nonce`、`auth_tag` 或安全凭据库别名

#### Scenario: DELETE Key 保持幂等边界与最少可用约束

- **GIVEN** 客户端调用 `DELETE /api/v1/ai-services/{id}/keys/{key_id}`
- **WHEN** Key 存在且删除后仍满足 Provider 的启用约束
- **THEN** 返回 HTTP 200 与 `data.deleted_key_id`，密文记录在事务内删除
- **AND** Key 不存在返回 404 `AISVC_KEY_NOT_FOUND`；删除最后一个启用 Key 会返回 409 `AISVC_LAST_ENABLED_KEY`

### Requirement: REQ-AISVC-CFG-01 — 持久化键、默认值、保留期与加密参数 (Capability: ai-services-configuration-defaults)

AI 服务模块 MUST 使用以下固定配置：localStorage 键 `aigc-ai-services-store-v1`、安全凭据库别名 `aigc.ai-services.credentials.master-key.v1`、AES-256-GCM、30 天 UI 偏好保留期、3 秒扫描防抖、10 秒超时、最多 3 次 failover 与 60 秒冷却。

#### Scenario: 首次启动装载全部工厂默认值

- **GIVEN** localStorage 与 AI 服务数据库均无历史配置
- **WHEN** 模块首次初始化
- **THEN** 使用 `activeTab=providers`、`selectedProviderId=null`、`detailPanelOpen=true`、`healthScanEnabled=true`、`healthScanIntervalMs=30000`
- **AND** 使用 `healthScanDebounceMs=3000`、`healthTimeoutMs=10000`、`failoverMaxAttempts=3`、`cooldownMs=60000`、`retentionDays=30`

#### Scenario: 每个 Key 使用独立 AES-256-GCM 参数

- **GIVEN** 安全凭据库已保存 256-bit 主密钥别名 `aigc.ai-services.credentials.master-key.v1`
- **WHEN** 服务端加密一个新 API Key
- **THEN** 为该 Key 生成独立 96-bit 随机 nonce 与 128-bit authentication tag，AAD 固定为 `provider_id:key_id:v1`
- **AND** 数据库只保存 `encrypted_key,nonce,auth_tag,key_version=1,last_four`，主密钥不得写入数据库或 localStorage

#### Scenario: 保留期与清除动作按固定键执行

- **GIVEN** UI 偏好已保存且凭据密文已写入数据库
- **WHEN** UI 偏好超过 30 天、用户执行清除 AI 服务数据或应用卸载
- **THEN** 过期清理仅移除 `aigc-ai-services-store-v1`；显式清除或卸载同时删除 AI 服务密文记录
- **AND** 显式清除或卸载删除安全凭据库别名并覆盖内存缓存，不触碰同源其他模块的持久化键

## BDD Scenarios（Stub）

#### Scenario: 注册 OpenAI Provider
Given 新 base_url = "https://api.openai.com/v1"
When POST /api/v1/ai-services 提交 + POST 一个 Key
Then refresh-models 返回 GPT-4 / 4o 等

#### Scenario: failover 三 Key 第一失败
Given 3 个 Key（k1, k2, k3），k1 已被速率限制（429）
When POST chat 用 k1
Then 自动重试 k2，成功；response 标记 fallback=true

#### Scenario: agent chat HITL 中断
Given agent 调 chat 但模型请求外部函数调用（含敏感操作）
When 触发 interrupt_on
Then SSE 推送 `ai-service:permission-required`，等 UI Command(resume)

## E2E Checklist

- [ ] Playwright: 添加 Provider → 选 model → 提交对话 → 流式返回
- [ ] 性能：3 Key 轮询，p95 latency <800ms（不重试）

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E。