---
layer: fact
---

# 03-01-plugin-system — Define（骨架）

> **状态**: 🟡 Stub
> **生效日期**: 2026-07-24
> **决策依赖**: [ADR-018](docs/adr.md#adr-018) agent_config 协议 + [ADR-029](docs/adr.md#adr-029) 应用层
> **所属层**: 应用层（Phase 4a）
> **视觉源**: [`aigc-desktop-ui.design/pages/plugins.html`](../../../../aigc-desktop-ui.design/pages/plugins.html)（标题: 插件管理 — AIGC Media Hub）← ⚠️ Designer 缺失，详见 `docs/prototypes/HANDOFF-DESIGNER.md`

## Why

插件系统原本是 ARCHITECTURE §4.1 "平台基因"，但 09 应放应用层而非基座——它依赖 02-01-deepagents-infra 才能真正实现 manifest 的 agent_config 协议。本 change 把"扫描 + 注册 + 启用 + 路由"和"agent_config 协议"一次性落地。

## Capabilities (≤5)

1. **Manifest 扫描 + 解析** — `plugin_registry` 表，启动时扫 `src/plugins/` + 用户目录
2. **路由挂载 + 侧边栏注册** — `moduleRegistryStore` 注入插件菜单项
3. **标签维度自动创建** — manifest 含 `tag_dimensions` 时自动建 category
4. **agent_config 协议扩展** — 新增字段 `enabled / system_prompt / skills / tools / permissions`
5. **SubAgent 自动创建** — manifest 含 agent_config 时调 02-01-deepagents-infra 创建实例

## Non-Goals

- 不实现插件市场/商店（Phase 3）
- 不实现沙箱隔离（基于约定：插件通过 @shared/ 调用）
- 不实现插件签名/校验（Phase 4）

## Design（简略）

```
manifest.json 示例：
{
  "id": "drama-bench",
  "name": "剧本创作台",
  "version": "1.0.0",
  "entry": "./plugins/drama-bench/index.tsx",
  "tag_dimensions": [{ "key": "drama-character", "name": "剧本角色" }],
  "agent_config": {
    "enabled": true,
    "system_prompt": "你是剧本创作助手...",
    "skills": ["./plugins/drama-bench/skills/"],
    "tools": ["asset_query", "tag_manage", "task_submit"]
  }
}
```

注册流程：
1. 扫描 → `plugin_registry` 表
2. 用户启用 → 路由挂载 + 创建 SubAgent（02-01-deepagents-infra API）
3. 事件：`plugin:enabled` / `plugin:disabled` / `plugin:subagent-created`

## Closure

`backend/src-tauri/src/modules/plugins/` 下 4 文件（registry/scanner/lifecycle/api）。前端 `moduleRegistryStore` 扩展。验收：装一个最小 drama-bench 插件（全套 manifest 含 agent_config）→ AgentPanel 调通 + 路由可见。

> Capabilities: 5 | Lines: 34 | Stub phase
