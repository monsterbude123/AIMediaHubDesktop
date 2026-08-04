---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
layer: fact
---

# 03-01-plugin-system — Spec（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-018](docs/adr.md#adr-018) + [ADR-029](docs/adr.md#adr-029) + [ADR-030](docs/adr.md#adr-030)
> **依赖模块**: 02-01-deepagents-infra（SubAgent 创建）

## Requirements

### REQ-1: ManifestSchema 扩展

新增字段（在 manifest-schema.json）：

```json
{
  "agent_config": {
    "type": "object",
    "properties": {
      "enabled": { "type": "boolean", "default": false },
      "system_prompt": { "type": "string" },
      "skills": { "type": "array", "items": { "type": "string" } },
      "tools": { "type": "array", "items": { "type": "string" } },
      "permissions": {
        "type": "object",
        "properties": {
          "allow": { "type": "array" },
          "deny": { "type": "array" }
        }
      }
    }
  }
}
```

向后兼容：agent_config 缺省视为无 agent 能力。

### REQ-2: PluginRegistry 增强

`plugin_registry` 表新增字段：

```sql
ALTER TABLE plugin_registry ADD COLUMN agent_session_id TEXT;  -- 关联到 deepagents session
ALTER TABLE plugin_registry ADD COLUMN agent_enabled INTEGER NOT NULL DEFAULT 0;
```

API：
- `GET /api/v1/plugins` — 列表
- `POST /api/v1/plugins/{id}/enable` — 启用（含 SubAgent 创建）
- `POST /api/v1/plugins/{id}/disable` — 禁用
- `POST /api/v1/plugins/scan` — 重扫

### REQ-3: SubAgent 创建协议

`enable` 流程：
1. 验证 manifest.agent_config 合法
2. 调 02-01-deepagents-infra `POST /agent/register` 传：
   ```
   {
     "plugin_id": "drama-bench",
     "system_prompt": "...",
     "tools": ["asset_query", "tag_manage", "task_submit"],
     "skills_paths": ["./plugins/drama-bench/skills/"]
   }
   ```
3. 收到 `session_id` 写回 `plugin_registry.agent_session_id`
4. 触发 `plugin:enabled` CustomEvent

### REQ-4: 权限继承

- SubAgent 默认继承 main agent 的 permissions
- manifest.permissions.allow 为额外白名单
- manifest.permissions.deny 为强制黑名单（不可绕过）

## 4. ADDED Requirements

> **变更范围**: 5 类缺口反推（状态机/错误边界/持久化/并发/API/配置默认值）— 9 个 REQ + 24 个 Scenario
> **前端权威实现**: `aigc-desktop-ui.design/pages/plugins.html` 反推（ActivityBar + Sidebar + Toolbar + Cards + RightPanel + BottomPanel + StatusBar）
> **后端权威实现**: `plugin_registry` 表 + `services/plugin/*` + SSE 通道（与 02-01-deepagents-infra `agent_session_id` 联动）

### Requirement: REQ-PLUGIN-LIFECYCLE-01 — 插件状态机（五态 + 转换条件）

插件生命周期固定 5 态：`installed` → `enabled` → `running` → `disabled` → `uninstalled`，外加 `error` 旁路态（runtime 异常时从 running 转入）。

#### Scenario: 五态完整定义

- **GIVEN** 系统启动扫描完成
- **WHEN** `plugin_registry` 表写入新插件
- **THEN** 默认状态为 `installed`（`agent_enabled=0`、`health_status='healthy'`）
- **AND** `enabled` 状态要求 `agent_enabled=1` 且 `agent_session_id IS NOT NULL`
- **AND** `running` 是 `enabled` 的运行时别名（同表行，但 `last_heartbeat_at` 在 60s 内）
- **AND** `disabled` 状态要求 `agent_enabled=0` 但保留 `plugin_dir` 文件
- **AND** `uninstalled` 状态要求 `plugin_dir` 已删除且 `plugin_registry` 行保留（软删，仅标记 `uninstalled_at` 时间戳）

#### Scenario: 转换条件矩阵

- **GIVEN** 任意插件处于 5 态之一
- **WHEN** 用户触发转换操作
- **THEN** `installed → enabled` 需 POST `/api/v1/plugins/{id}/enable` 返回 200 + `agent_session_id` 非空
- **AND** `enabled → disabled` 需 POST `/api/v1/plugins/{id}/disable` 返回 200
- **AND** `enabled → error` 自动触发：SubAgent 注册失败 / 60s 心跳超时 / API Key 失效
- **AND** `error → enabled` 需用户重新触发 enable（不允许自动恢复）
- **AND** `disabled → enabled` 直接调用 enable 端点（无需重装）
- **AND** 任意非 uninstalled 状态 → `uninstalled` 需 DELETE 端点 + 二次确认弹窗

#### Scenario: 状态机非法转换拒绝

- **GIVEN** 插件处于 `uninstalled` 状态
- **WHEN** 用户点击「启用」按钮
- **THEN** 后端返回 409 Conflict + 错误码 `PLUGIN_STATE_INVALID`
- **AND** 前端 toast 红色左边框 + 文案"插件已卸载，请重新安装"

### Requirement: REQ-PLUGIN-STATE-01 — 实时健康状态灯（4 色编码）

插件列表 sidebar 与卡片同步显示 4 色状态点：绿（healthy）/ 红（error）/ 灰（disabled）/ 黄（warning/idle）。

#### Scenario: 4 色状态点渲染

- **GIVEN** `plugin_registry` 表存在 5 个插件（demo-plugin/metadata-extractor/batch-renamer/auto-tag-ai/image-optimizer）
- **WHEN** Sidebar 列表渲染
- **THEN** demo-plugin/metadata-extractor/batch-renamer 显示绿点 `bg-state-success`
- **AND** auto-tag-ai 显示红点 `bg-state-error` + 卡片红色「错误」徽章
- **AND** image-optimizer 显示灰点 `bg-muted-foreground` + opacity:0.5
- **AND** StatusBar 汇总文案形如 `3 已启用 · 1 错误 · 1 禁用`

#### Scenario: 健康状态切换实时同步

- **GIVEN** auto-tag-ai 当前 red 状态（API Key 失效）
- **WHEN** 用户在「设置」面板更新 API Key 并保存
- **THEN** 后端 POST `/api/v1/plugins/{id}/restart` 触发重试
- **AND** 重试成功 → Sidebar 状态点 200ms 内变绿（订阅 SSE `plugin:event:health_changed`）
- **AND** 重试失败 → 保持红点 + 更新 `error_message` 字段

#### Scenario: 状态点 SSE 推送契约

- **GIVEN** 任意插件运行时异常
- **WHEN** 后端 `services/plugin/emit_health_change()` 触发
- **THEN** 广播 SSE 事件 `plugin:event:health_changed` payload `{plugin_id, from_state, to_state, error_message?, ts}`
- **AND** 前端 Zustand store 更新 `healthMap[plugin_id]` 后触发 sidebar 重渲染

### Requirement: REQ-PLUGIN-UI-01 — 插件管理页三栏布局

`plugins.html` 反推三栏布局：Sidebar(64w) + Center(flex-1) + RightPanel(w-96)，加 BottomPanel(h-28) 与 TitleBar/StatusBar。

#### Scenario: 标准布局渲染

- **GIVEN** 视口宽度 ≥1280px
- **WHEN** 导航至 `/plugins` 路由
- **THEN** ActivityBar 12 宽 + Sidebar 256 宽 + Center 弹性 + RightPanel 384 宽
- **AND** BottomPanel 112 高显示日志/输出 双 Tab
- **AND** StatusBar 24 高显示实时统计 + 版本号
- **AND** ActivityBar 第 4 项（puzzle 图标）`bg-primary-muted` + 左侧 2px primary 竖条标记 active

#### Scenario: 4 断点响应式

- **GIVEN** 视口宽度变化触发断点切换
- **WHEN** 重新布局
- **THEN** ≥1280px: 完整 5 区域布局
- **AND** 1024-1279px: RightPanel 滑出抽屉（translateX 300ms）
- **AND** 768-1023px: Sidebar → 图标栏，RightPanel 全宽覆盖
- **AND** <768px: BottomPanel h-30 固定底部，RightPanel 全屏

### Requirement: REQ-PLUGIN-UI-02 — 筛选 Pills + 搜索 + 排序

Toolbar 含 4 筛选 Pills（全部/已启用/已禁用/有更新）+ 搜索框（180w）+ 全局搜索 ⌘K。

#### Scenario: 4 Pills 切换过滤

- **GIVEN** 系统存在 6 个插件（3 enabled + 1 error + 1 disabled + 1 待更新）
- **WHEN** 用户点击「已启用」Pill
- **THEN** 卡片网格仅显示 3 个 enabled 插件
- **AND** active Pill `bg-primary-muted` + `color-primary` + 1px 边框
- **AND** 其他 Pill `color-muted-foreground` 灰态
- **AND** 再次点击「全部」Pill → 恢复 6 卡显示

#### Scenario: 搜索过滤（180w 输入框）

- **GIVEN** 用户在 Toolbar 搜索框输入 `metadata`
- **WHEN** 输入触发（防抖 200ms）
- **THEN** 卡片网格仅显示 metadata-extractor
- **AND** 大小写不敏感匹配 plugin name + description

#### Scenario: 全局搜索 ⌘K 快捷键

- **GIVEN** 用户在任何页面按下 `Cmd+K`（macOS）/ `Ctrl+K`（Windows）
- **WHEN** 快捷键监听触发
- **THEN** TitleBar 全局搜索框聚焦 + 显示 `⌘K` 徽章
- **AND** 输入文本触发全应用插件搜索（跨页面）
- **AND** ESC 键关闭搜索 + 失焦

### Requirement: REQ-PLUGIN-REGISTRY-01 — 插件详情侧栏（RightPanel）

RightPanel 显示 6 项属性 + 描述 + 变更日志 + 操作按钮。

#### Scenario: 6 属性完整渲染

- **GIVEN** 用户选中 metadata-extractor 卡片
- **WHEN** RightPanel 渲染
- **THEN** 显示 6 属性（作者/许可证/安装时间/最后更新/权限/依赖）
- **AND** 权限 chips 显示 `assets:read` + `assets:write` + `metadata:read`（绿底色）
- **AND** 依赖行显示 `无` 或具体依赖名 + 版本约束

#### Scenario: 变更日志版本徽章

- **GIVEN** 插件 manifest 含 changelog 字段
- **WHEN** RightPanel 「变更日志」section 渲染
- **THEN** 显示 3 条记录（v2.1.0/v2.0.0/v1.5.2）
- **AND** 最新版本徽章 `bg-primary-muted` + `color-primary` 突出显示
- **AND** 历史版本徽章 `bg-subtle` + `color-muted-foreground`

#### Scenario: 错误态详情查看

- **GIVEN** auto-tag-ai 处于 error 状态
- **WHEN** 用户点击「查看错误」按钮
- **THEN** 弹出 Modal 显示 `error_message` 完整堆栈
- **AND** 提供「打开日志」跳转 + 「重新启用」按钮

### Requirement: REQ-PLUGIN-BE-01 — 插件生命周期 API（5 端点）

后端提供 5 个 REST 端点，覆盖 list/install/enable/disable/uninstall。

#### Scenario: 列表查询含元数据

- **GIVEN** `plugin_registry` 表存在 6 行
- **WHEN** 客户端请求 `GET /api/v1/plugins`
- **THEN** 响应 200 + `{success: true, data: {plugins: [{id, name, version, author, license, installed_at, last_updated_at, state, health, permissions, dependencies, star, downloads}], total: 6}}`
- **AND** 默认按 `installed_at DESC` 排序

#### Scenario: 安装端点路径校验

- **GIVEN** 用户点击「从文件安装」选择本地 zip/tar.gz
- **WHEN** POST `/api/v1/plugins/install` multipart 上传
- **THEN** 后端解压到 `plugins/{plugin_id}/` + 校验 manifest.json Schema
- **AND** 校验通过 → 写入 `plugin_registry`（state=installed）
- **AND** 校验失败 → 返回 400 + 错误码 `MANIFEST_INVALID` + 行内错误详情

#### Scenario: 启用端点 SubAgent 协议

- **GIVEN** 插件处于 installed/disabled 状态
- **WHEN** POST `/api/v1/plugins/{id}/enable`
- **THEN** Step 1: 校验 manifest.agent_config 合法（JSON Schema）
- **AND** Step 2: 调 02-01-deepagents-infra `POST /agent/register` 传 `{plugin_id, system_prompt, tools, skills_paths}`
- **AND** Step 3: 收到 `session_id` 写回 `plugin_registry.agent_session_id`
- **AND** Step 4: 触发 SSE `plugin:event:enabled`
- **AND** Step 5: 返回 200 + `{session_id, enabled_at}`

#### Scenario: 卸载二次确认幂等

- **GIVEN** 用户点击「卸载」按钮
- **WHEN** 弹出确认 Modal 用户点击「确认卸载」
- **THEN** DELETE `/api/v1/plugins/{id}` 执行
- **AND** 后端软删：标记 `uninstalled_at` 时间戳 + 删除 `plugin_dir` 文件
- **AND** 返回 200 + `{uninstalled_at}`
- **AND** 重复删除 → 返回 200 + `deleted: 0`（幂等）

### Requirement: REQ-PLUGIN-EVENTS-01 — 插件事件总线（SSE 推送）

`GET /api/v1/plugins/events` SSE 通道，事件命名空间 `plugin:event:{name}`，支持 4 类事件。

#### Scenario: SSE 连接建立

- **GIVEN** 前端 `usePluginEventBus` hook 启动
- **WHEN** 建立 `EventSource('/api/v1/plugins/events')`
- **THEN** 后端返回 `Content-Type: text/event-stream` + `Cache-Control: no-cache`
- **AND** 连接保持，心跳事件每 30s 推送一次（保活）
- **AND** 断线自动重连（指数退避 1s/2s/4s/8s/30s 上限）

#### Scenario: 4 类事件订阅

- **GIVEN** SSE 连接 active
- **WHEN** 后端触发事件
- **THEN** `plugin:event:enabled` payload `{plugin_id, session_id, ts}`
- **AND** `plugin:event:disabled` payload `{plugin_id, ts}`
- **AND** `plugin:event:health_changed` payload `{plugin_id, from_state, to_state, error_message?, ts}`
- **AND** `plugin:event:uninstalled` payload `{plugin_id, ts}`
- **AND** 前端 Zustand store 接收 + 更新对应 slice + 触发 UI 重渲染

#### Scenario: SSE 断线暂停健康扫描

- **GIVEN** SSE 连接断开（`readyState !== OPEN`）
- **WHEN** `usePluginEventBus` 检测到断开
- **THEN** 触发 `useSourceHealth` 的 `isPaused = true` 逻辑
- **AND** 定时器清除，避免 idle 误报
- **AND** 重连成功后全量重扫 6 个插件状态

### Requirement: REQ-PLUGIN-PERMISSION-01 — 权限申请与审计

SubAgent 权限继承 main agent + manifest.allow/deny 控制 + 运行时审计日志。

#### Scenario: 权限继承默认值

- **GIVEN** 插件 manifest.permissions 字段为空
- **WHEN** 启用插件
- **THEN** SubAgent 默认继承 main agent 的 permissions（白名单全集）
- **AND** manifest.permissions.deny 为强制黑名单（不可绕过）
- **AND** manifest.permissions.allow 为额外白名单（追加到继承集）

#### Scenario: 黑名单强制拒绝

- **GIVEN** main agent 拥有 `assets:delete` 权限
- **WHEN** 插件 manifest.permissions.deny 包含 `assets:delete`
- **THEN** SubAgent 调用 `assets:delete` 工具时返回 403 Forbidden
- **AND** 审计日志记录 `plugin_id, tool, denied_reason, ts`
- **AND** SSE 推送 `plugin:event:permission_denied`

#### Scenario: 权限审计日志持久化

- **GIVEN** 插件运行时调用任意 tool
- **WHEN** 调用完成
- **THEN** 写入 `plugin_audit_log` 表（plugin_id, tool, params_hash, result_status, ts）
- **AND** 保留 90 天后自动清理
- **AND** 用户可在详情面板「审计日志」Tab 查看最近 50 条

### Requirement: REQ-PLUGIN-ERR-01 — 错误日志面板（BottomPanel）

BottomPanel 显示 INFO/WARN/ERROR 三级日志，按 `[plugin_name]` 前缀过滤。

#### Scenario: 三级日志渲染

- **GIVEN** 系统存在 5 条日志（2 INFO + 1 ERROR + 1 WARN + 1 系统 INFO）
- **WHEN** BottomPanel 「日志」Tab 渲染
- **THEN** INFO 标签 `bg-primary-muted` + `color-primary`
- **AND** WARN 标签 `bg-state-warning-muted` + `color-state-warning`
- **AND** ERROR 标签 `bg-state-error-muted` + `color-state-error`
- **AND** 每条日志显示时间戳(HH:MM:SS) + 等级 + 消息体

#### Scenario: 日志过滤与导出

- **GIVEN** BottomPanel 显示 100 条日志
- **WHEN** 用户输入过滤关键词 `[auto-tag-ai]`
- **THEN** 仅显示该插件相关日志
- **AND** 点击「导出」按钮下载 `plugin-logs-{YYYYMMDD-HHmmss}.txt`
- **AND** 文件 UTF-8 编码 + LF 换行符

#### Scenario: 日志环形缓冲上限 500

- **GIVEN** `pluginLogsStore` 内存缓冲已满 500 条
- **WHEN** 第 501 条日志产生
- **THEN** 最旧条目被 FIFO 移除
- **AND** 新条目追加队尾
- **AND** 缓冲上限恒定 500（防内存泄漏）

### Requirement: REQ-PLUGIN-CONFIG-01 — 持久化配置（4 localStorage key）

用户偏好持久化到 localStorage，含 4 个 key + 默认值 + 校验。

#### Scenario: 4 个 key 默认值

- **GIVEN** 首次打开插件管理页
- **WHEN** 渲染
- **THEN** `aigc-plugin-filter-v1` 默认 `{filter: 'all', sort: 'installed_desc'}`
- **AND** `aigc-plugin-sidebar-tab-v1` 默认 `'installed'`（已安装 Tab）
- **AND** `aigc-plugin-search-query-v1` 默认 `''`
- **AND** `aigc-plugin-detail-collapsed-v1` 默认 `false`

#### Scenario: 持久化与 reload 恢复

- **GIVEN** 用户筛选「已启用」Pill + 搜索 `metadata` + 切换「市场」Tab
- **WHEN** Zustand `persist` 中间件触发 + 页面刷新
- **THEN** 3 个 key 写入 localStorage
- **AND** 刷新后自动恢复：filter=已启用 + query=metadata + tab=市场
- **AND** localStorage 不可用时降级内存（不崩溃）

#### Scenario: 配置 schema 校验

- **GIVEN** localStorage 中 `aigc-plugin-filter-v1` 被外部修改为 `{filter: 'invalid'}`
- **WHEN** Zustand persist rehydrate
- **THEN** 校验失败 → 降级默认值 `{filter: 'all', sort: 'installed_desc'}`
- **AND** 写入 console.warn 提示数据损坏

### Requirement: REQ-PLUGIN-CONFIG-02 — 运行时配置默认值

5 个运行时配置项：扫描间隔/cooldown/最大日志条数/SSE 重连上限/搜索防抖。

#### Scenario: 5 配置项默认值表

- **GIVEN** 系统首次启动
- **WHEN** `usePluginConfig` hook 初始化
- **THEN** `healthCheckIntervalMs` = 5000（5s，范围 1000-30000）
- **AND** `healthCooldownMs` = 60000（60s，范围 10000-600000）
- **AND** `maxPluginLogs` = 500（范围 100-5000）
- **AND** `sseMaxReconnectSeconds` = 30（范围 5-300）
- **AND** `searchDebounceMs` = 200（范围 50-1000）

#### Scenario: SH-CONFIG 约束校验

- **GIVEN** 用户在 SystemSettingsPage 调整 2 滑块
- **WHEN** 设置 `healthCheckIntervalMs=1000` + `healthCooldownMs=60000`
- **THEN** `validatePluginConfig` 校验 `cooldown >= checkInterval * 2`（60000 >= 2000 通过）
- **AND** 写入 store + 触发 health 扫描器重建定时器

---## Invariants（Stub）

- **INV-PLUG-01**: 启用插件必须存在有效 manifest（JSON Schema 校验失败 → 拒绝）
- **INV-PLUG-02**: SubAgent 必须在 deepagents 启动后创建（启动顺序保证）
- **INV-PLUG-03**: 同一 plugin_id 不能重复启用

## BDD Scenarios（Stub）

#### Scenario: 装载 drama-bench 插件
Given src/plugins/drama-bench/manifest.json 含 agent_config
When 应用启动扫描
Then plugin_registry 写入该插件，disabled 状态
And ActivityBar 显示「剧本创作台」图标

#### Scenario: 启用插件含 agent_config
Given plugin 处于 disabled
When 用户在 settings 点击「启用」
Then deepagents-infra 收到 register 请求，返回 session_id
And plugin:enabled 事件广播，前端模块可见

#### Scenario: 插件 agent 调工具
Given drama-bench 已启用，SubAgent 已注册
When 用户在 AgentPanel 输入询问资产
Then agent.tool_call(asset_query) → 返回 10 条 → agent 流式回复

## E2E Checklist

- [ ] Playwright: 装 drama-bench → 启用 → AgentPanel 输入 → 看到 SubAgent 响应
- [ ] Playwright: 禁用插件 → SubAgent 不再可调用

> **审批门禁**: 等候 spec-writer agent 补齐 ≥3 BDD / ≥2 Invariants / ≥3 E2E。
