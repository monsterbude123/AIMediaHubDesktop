---
v10_simplified: true
v10_simplified_at: 2026-07-27
v10_source: migrate-v9-to-v10
v10_keep: spec.md + prototypes/ + contracts/
v10_drop: plan.md + tasks.md + checklist.md + _invalidated/
v10_note: 本 change 已完成 V10 简化迁移，AI 重新进入时按 Trae /spec → Spec-Enhancer 走 5 阶段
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

## Invariants（Stub）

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
