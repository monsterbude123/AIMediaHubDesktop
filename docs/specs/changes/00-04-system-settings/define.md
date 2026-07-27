# 00-04-system-settings — Define

> **状态**: 🟢 review
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-029](docs/adr.md#adr-029) 四层架构 + [ADR-030](docs/adr.md#adr-030) 模块次序
> **所属层**: 基座层（Phase 1d）
> **视觉源**: [`aigc-desktop-ui.design/pages/settings.html`](../../../../aigc-desktop-ui.design/pages/settings.html)（标题: 系统设置 — AIGC Media Hub）

## Why

应用需要运行时 KV 配置中心。`system_settings` 表已在 01-scaffold-foundation 创建（migration 012），但目前未暴露 REST 端点、`useAppConfigStore` 持久化到 localStorage（不是 SQLite）、设置页 UI 仅消费 ModuleConfigContribution 协议。编排层 agent 必须有 LLM 默认配置入口，但不希望与 01-01-ai-services 重复建 Key 池——基座层补齐 KV + 设置页，与编排层解耦。

## Capabilities (≤5)

1. **KV CRUD REST 端点** — `GET/PUT/DELETE /api/v1/config/{key}` + `POST /api/v1/config/bulk`
2. **useAppConfigStore 后端持久化** — 从 localStorage 改为 system_settings 表，跨设备/重启一致
3. **SystemSettingsPage 入口** — ActivityBar 添加"设置"图标，渲染 settings 域
4. **agent LLM 默认项 schema** — 预留 `agent.default_model` / `agent.default_provider` / `agent.system_prompt_suffix`
5. **跨标签页同步** — 监听 `storage` event，4 边界处理（正常 / null / 非法 JSON / key 不匹配）

## Non-Goals

- 不重写 ModuleConfigContribution（已 working）
- 不动 figment 启动配置（只管运行时）
- 不接管 plugin 私有 settings（按 ModuleConfigContribution 协议）

## Design（简略）

```
system_settings 表（已存在）
   ↓ useAppConfigStore 改为读 system_settings（react-query）
   ↓ SystemSettingsPage 渲染（按 contribution 分组）
   ↓ agent 启动时通过 /api/v1/config/agent.default_* 读 LLM 默认
```

## Closure

`backend/src/modules/settings/` 下 3 文件（routes/services/types）+ `frontend/src/pages/SystemSettingsPage.tsx` + 修改 `useAppConfigStore.ts`。契约：4 endpoint + 1 table。验收：设置变更 live 生效、reload 不丢、跨标签页同步。

> Capabilities: 5 | Lines: 40 | Spec/Prototypes/Contract 已就绪
